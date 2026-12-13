package dockerinfo

import (
	"errors"
	"fmt"
	"path"
	"slices"
	"strings"

	"golang.org/x/crypto/ssh"
)

type ComposeProjectFiles struct {
	Directory string
	Configs   []string
	EnvFiles  []string
}

func composeProjectPaths(directory, list string) ([]string, error) {
	var files []string
	if list == "" {
		return files, nil
	}
	for _, entry := range strings.Split(list, ",") {
		entry = strings.TrimSpace(entry)
		if entry == "" || entry == "-" || strings.Contains(entry, "://") {
			return nil, fmt.Errorf("ruta de proyecto Compose no disponible en el host: %q", entry)
		}
		if !path.IsAbs(entry) {
			entry = path.Join(directory, entry)
		}
		files = append(files, path.Clean(entry))
	}
	return files, nil
}

var errComposeProjectAbsent = errors.New("no se encontraron contenedores del proyecto Compose")

func stackComposeProject(containers []ExplorerContainer, project string) (ComposeProjectFiles, error) {
	var files ComposeProjectFiles
	found := false
	for _, container := range containers {
		labels := container.Config.Labels
		if labels["com.docker.compose.project"] != project || labels["com.docker.stack.namespace"] != "" {
			continue
		}
		found = true
		directory := labels["com.docker.compose.project.working_dir"]
		if !path.IsAbs(directory) || labels["com.docker.compose.project.config_files"] == "" {
			continue
		}
		directory = path.Clean(directory)
		configs, err := composeProjectPaths(directory, labels["com.docker.compose.project.config_files"])
		if err != nil {
			return files, err
		}
		envFiles, err := composeProjectPaths(directory, labels["com.docker.compose.project.environment_file"])
		if err != nil {
			return files, err
		}
		if files.Directory != "" && (files.Directory != directory || !slices.Equal(files.Configs, configs) ||
			!slices.Equal(files.EnvFiles, envFiles)) {
			return files, fmt.Errorf("los contenedores del stack indican distintas configuraciones de Compose")
		}
		files = ComposeProjectFiles{Directory: directory, Configs: configs, EnvFiles: envFiles}
	}
	if !found {
		return files, errComposeProjectAbsent
	}
	if files.Directory == "" {
		return files, fmt.Errorf("Docker no informa el directorio y los archivos Compose del stack")
	}
	return files, nil
}

func portainerHostProject(containers []ExplorerContainer, files ComposeProjectFiles) (ComposeProjectFiles, bool) {
	if !slices.ContainsFunc(files.Configs, portainerComposePath.MatchString) ||
		!strings.HasPrefix(files.Directory, "/data/compose/") {
		return ComposeProjectFiles{}, false
	}
	portainer, _ := localPortainerServer(containers)
	if portainer == nil {
		return ComposeProjectFiles{}, false
	}
	for _, mount := range portainer.Mounts {
		if mount.Destination != "/data" || !path.IsAbs(mount.Source) ||
			(mount.Type != "volume" && mount.Type != "bind") {
			continue
		}
		translate := func(filename string) string {
			if relative, ok := strings.CutPrefix(filename, "/data/"); ok {
				return path.Join(mount.Source, relative)
			}
			return filename
		}
		mapped := ComposeProjectFiles{Directory: translate(files.Directory)}
		for _, config := range files.Configs {
			mapped.Configs = append(mapped.Configs, translate(config))
		}
		for _, envFile := range files.EnvFiles {
			mapped.EnvFiles = append(mapped.EnvFiles, translate(envFile))
		}
		return mapped, true
	}
	return ComposeProjectFiles{}, false
}

func (files ComposeProjectFiles) checkPaths() string {
	checks := []string{"cd " + shellQuote(files.Directory)}
	for _, paths := range [][]string{files.Configs, files.EnvFiles} {
		for _, filename := range paths {
			checks = append(checks, "test -f "+shellQuote(filename), "test -r "+shellQuote(filename))
		}
	}
	return strings.Join(checks, " && ")
}

func (files ComposeProjectFiles) command(project, action string) string {
	args := []string{"docker compose --project-directory", shellQuote(files.Directory),
		"--project-name", shellQuote(project)}
	if action != "up" && action != "pull" {
		args = append(args, "--profile '*'")
	}
	for _, filename := range files.Configs {
		args = append(args, "--file", shellQuote(filename))
	}
	for _, filename := range files.EnvFiles {
		args = append(args, "--env-file", shellQuote(filename))
	}
	if action == "up" {
		return strings.Join(args, " ") + " up -d"
	}
	return strings.Join(args, " ") + " " + action
}

func ControlExplorerStack(client *ssh.Client, password, project, action string, snapshot *ExplorerSnapshot, saved *ComposeProjectFiles, remember func(ComposeProjectFiles) error) error {
	if project == "" {
		return fmt.Errorf("proyecto Compose requerido")
	}
	switch action {
	case "start", "stop", "restart", "pull", "up", "down":
	default:
		return fmt.Errorf("acción inválida")
	}
	files, err := stackComposeProject(snapshot.Containers, project)
	if errors.Is(err, errComposeProjectAbsent) && saved != nil && (action == "up" || action == "pull") {
		files = *saved
	} else if err != nil {
		return err
	}
	if snapshot.EngineID == "" {
		return fmt.Errorf("Docker no informa la identidad del motor")
	}
	candidates := []ComposeProjectFiles{files}
	if mapped, ok := portainerHostProject(snapshot.Containers, files); ok {
		candidates = append(candidates, mapped)
	}

	engine := `[ "$(docker info --format '{{.ID}}')" = ` + shellQuote(snapshot.EngineID) + " ]"
	// Choose paths and privileges with read-only checks before running the action once.
	for _, candidate := range candidates {
		for _, sudo := range []bool{false, true} {
			check := candidate.checkPaths() + " && " + engine
			probe := check + " && docker compose version >/dev/null"
			if _, err := runExplorerCommand(client, password, probe, sudo); err != nil {
				continue
			}
			if action == "down" {
				if err := remember(files); err != nil {
					return fmt.Errorf("no se pudo conservar el proyecto Compose: %w", err)
				}
			}
			command := check + " && " + candidate.command(project, action)
			_, err := runExplorerCommand(client, password, command, sudo)
			if err != nil {
				return fmt.Errorf("docker compose %s: %w", action, err)
			}
			return nil
		}
	}
	return fmt.Errorf("no se pudo acceder a los archivos del stack o a Docker Compose en el motor detectado")
}
