package main

import (
	"encoding/json"
	"fmt"
	"net/url"

	"github.com/wailsapp/wails/v3/pkg/application"
	"ssh-gui/backend/dockerinfo"
)

func (a *App) OpenDockerExplorerWindow(sessionID string) error {
	if _, ok := a.sessionManager.Get(sessionID); !ok {
		return fmt.Errorf("sesion no encontrada")
	}
	window := application.Get().Window.NewWithOptions(application.WebviewWindowOptions{
		URL:   "/#/docker-explorer?session=" + url.QueryEscape(sessionID),
		Title: "Docker - Condui", Width: 1200, Height: 800, MinWidth: 760, MinHeight: 540,
		BackgroundColour: application.NewRGB(240, 240, 247),
	})
	window.Show()
	return nil
}

func (a *App) GetDockerExplorerSnapshot(sessionID string) (*dockerinfo.ExplorerSnapshot, error) {
	session, ok := a.sessionManager.Get(sessionID)
	if !ok {
		return nil, fmt.Errorf("sesion desconectada")
	}
	snapshot, err := dockerinfo.GetExplorerSnapshot(session.Client, session.SudoPassword)
	if err != nil {
		return nil, err
	}
	if session.ConnectionID != "" && snapshot.EngineID != "" {
		snapshot.RememberedProjects, err = a.database.DockerComposeProjects(session.ConnectionID, snapshot.EngineID)
		if err != nil {
			return nil, err
		}
	}
	return snapshot, nil
}

func (a *App) DeleteDockerExplorerImage(sessionID, imageID string) error {
	session, ok := a.sessionManager.Get(sessionID)
	if !ok {
		return fmt.Errorf("sesion desconectada")
	}
	return dockerinfo.DeleteExplorerImage(session.Client, session.SudoPassword, imageID)
}

func (a *App) ControlDockerExplorerStack(sessionID, project, action string) error {
	session, ok := a.sessionManager.Get(sessionID)
	if !ok {
		return fmt.Errorf("sesion desconectada")
	}
	snapshot, err := dockerinfo.GetExplorerSnapshot(session.Client, session.SudoPassword)
	if err != nil {
		return err
	}

	var saved *dockerinfo.ComposeProjectFiles
	if (action == "up" || action == "pull") && session.ConnectionID != "" && snapshot.EngineID != "" {
		config, err := a.database.DockerComposeProject(session.ConnectionID, snapshot.EngineID, project)
		if err != nil {
			return err
		}
		if config != nil {
			saved = new(dockerinfo.ComposeProjectFiles)
			if err := json.Unmarshal(config, saved); err != nil {
				return err
			}
		}
	}
	remember := func(files dockerinfo.ComposeProjectFiles) error {
		if session.ConnectionID == "" {
			return fmt.Errorf("la sesión no tiene una conexión guardada")
		}
		config, err := json.Marshal(files)
		if err != nil {
			return err
		}
		return a.database.RememberDockerComposeProject(session.ConnectionID, snapshot.EngineID, project, config)
	}
	return dockerinfo.ControlExplorerStack(session.Client, session.SudoPassword, project, action, snapshot, saved, remember)
}

func (a *App) DeleteDockerExplorerVolume(sessionID, name string) error {
	session, ok := a.sessionManager.Get(sessionID)
	if !ok {
		return fmt.Errorf("sesion desconectada")
	}
	return dockerinfo.DeleteExplorerVolume(session.Client, session.SudoPassword, name)
}

func (a *App) DeleteDockerExplorerNetwork(sessionID, id string) error {
	session, ok := a.sessionManager.Get(sessionID)
	if !ok {
		return fmt.Errorf("sesion desconectada")
	}
	return dockerinfo.DeleteExplorerNetwork(session.Client, session.SudoPassword, id)
}

func (a *App) ReadDockerExplorerPortainerComposeFile(sessionID, path string) (*dockerinfo.ExplorerComposeFile, error) {
	session, ok := a.sessionManager.Get(sessionID)
	if !ok {
		return nil, fmt.Errorf("sesion desconectada")
	}
	return dockerinfo.ReadPortainerComposeFile(session.Client, session.SudoPassword, path)
}

func (a *App) SaveDockerExplorerPortainerComposeFile(sessionID, path, containerID, content string) error {
	session, ok := a.sessionManager.Get(sessionID)
	if !ok {
		return fmt.Errorf("sesion desconectada")
	}
	return dockerinfo.SavePortainerComposeFile(session.Client, session.SudoPassword, path, containerID, content)
}
