package dockerinfo

import (
	"archive/tar"
	"bytes"
	"fmt"
	"io"
	"path"
	"regexp"
	"strings"

	"golang.org/x/crypto/ssh"
)

type ExplorerComposeFile struct {
	Content     string
	Location    string
	ContainerID string
}

var portainerComposePath = regexp.MustCompile("^/data/compose/[0-9]+/.+")
var portainerImage = regexp.MustCompile("^((docker[.]io|index[.]docker[.]io)/)?portainer/(portainer|portainer-ce|portainer-ee)([:@].+)?$")

var portainerAgentImage = regexp.MustCompile("^((docker[.]io|index[.]docker[.]io)/)?portainer/agent([:@].+)?$")

func localPortainerServer(containers []ExplorerContainer) (*ExplorerContainer, bool) {
	var server *ExplorerContainer
	agent := false
	ambiguous := false
	for i := range containers {
		container := &containers[i]
		image := container.Config.Image
		agent = agent || portainerAgentImage.MatchString(image)
		if !portainerImage.MatchString(image) {
			continue
		}
		for _, mount := range container.Mounts {
			if mount.Destination == "/data" && (mount.Type == "volume" || mount.Type == "bind") {
				ambiguous = ambiguous || server != nil
				server = container
				break
			}
		}
	}
	if ambiguous {
		return nil, agent
	}
	return server, agent
}

func portainerComposeContainer(client *ssh.Client, password, filename string) (*ExplorerContainer, error) {
	if !portainerComposePath.MatchString(filename) {
		return nil, fmt.Errorf("ruta de Compose de Portainer invalida")
	}
	snapshot, err := GetExplorerSnapshot(client, password)
	if err != nil {
		return nil, err
	}
	portainer, _ := localPortainerServer(snapshot.Containers)
	if portainer == nil {
		return nil, fmt.Errorf("no se pudo identificar un servidor local de Portainer")
	}
	knownPath := false
	for _, container := range snapshot.Containers {
		labels := container.Config.Labels
		for _, entry := range strings.Split(labels["com.docker.compose.project.config_files"], ",") {
			entry = strings.TrimSpace(entry)
			if entry == "" || entry == "-" {
				continue
			}
			if !path.IsAbs(entry) {
				entry = path.Join(labels["com.docker.compose.project.working_dir"], entry)
			}
			knownPath = knownPath || path.Clean(entry) == filename
		}
	}
	if !knownPath {
		return nil, fmt.Errorf("archivo de Compose no localizado en Portainer")
	}
	return portainer, nil
}

func readPortainerComposeArchive(client *ssh.Client, password, containerID, filename string) (*tar.Reader, *tar.Header, error) {
	archive, err := explorerCommand(client, password, "docker cp "+shellQuote(containerID+":"+filename)+" -")
	if err != nil {
		return nil, nil, err
	}
	reader := tar.NewReader(bytes.NewReader(archive))
	header, err := reader.Next()
	if err != nil || header.Typeflag != tar.TypeReg || path.Base(header.Name) != path.Base(filename) {
		return nil, nil, fmt.Errorf("archivo de Compose invalido")
	}
	return reader, header, nil
}

func ReadPortainerComposeFile(client *ssh.Client, password, filename string) (*ExplorerComposeFile, error) {
	filename = path.Clean(filename)
	portainer, err := portainerComposeContainer(client, password, filename)
	if err != nil {
		return nil, err
	}
	reader, _, err := readPortainerComposeArchive(client, password, portainer.ID, filename)
	if err != nil {
		return nil, err
	}
	content, err := io.ReadAll(reader)
	if err != nil {
		return nil, err
	}
	return &ExplorerComposeFile{
		Content:     string(content),
		Location:    strings.TrimPrefix(portainer.Name, "/") + ":" + filename,
		ContainerID: portainer.ID,
	}, nil
}

func SavePortainerComposeFile(client *ssh.Client, password, filename, containerID, content string) error {
	filename = path.Clean(filename)
	portainer, err := portainerComposeContainer(client, password, filename)
	if err != nil {
		return err
	}
	if portainer.ID != containerID {
		return fmt.Errorf("el contenedor de Portainer cambió desde que se abrió el archivo")
	}
	_, original, err := readPortainerComposeArchive(client, password, containerID, filename)
	if err != nil {
		return err
	}

	var archive bytes.Buffer
	writer := tar.NewWriter(&archive)
	header := &tar.Header{
		Name: path.Base(filename), Typeflag: tar.TypeReg, Size: int64(len(content)),
		Mode: original.Mode, Uid: original.Uid, Gid: original.Gid,
	}
	if err := writer.WriteHeader(header); err != nil {
		return err
	}
	if _, err := io.WriteString(writer, content); err != nil {
		return err
	}
	if err := writer.Close(); err != nil {
		return err
	}

	session, err := client.NewSession()
	if err != nil {
		return err
	}
	defer session.Close()

	// Keep file contents and the sudo password off the remote command line.
	copyArchive := "docker cp -a - " + shellQuote(containerID+":"+path.Dir(filename)+"/")
	probe := "docker container inspect " + shellQuote(containerID)
	var readPassword string
	sudo := "sudo -n"
	session.Stdin = &archive
	if password != "" {
		readPassword = "IFS= read -r password || exit 1\n"
		sudo = `printf '%s\n' "$password" | sudo -S -p ''`
		session.Stdin = io.MultiReader(strings.NewReader(password+"\n"), &archive)
	}
	command := readPassword + `archive=$(mktemp) || exit 1
trap 'rm -f -- "$archive"' EXIT
cat > "$archive" || exit 1
if ` + probe + ` >/dev/null 2>&1; then
  ` + copyArchive + ` < "$archive"
else
  ` + sudo + " sh -c " + shellQuote(copyArchive+` < "$1"`) + ` sh "$archive"
fi`
	if err := session.Run("sh -c " + shellQuote(command)); err != nil {
		return fmt.Errorf("no se pudo guardar el archivo de Compose en Portainer: %w", err)
	}
	return nil
}
