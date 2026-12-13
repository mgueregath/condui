package storage

import (
	"database/sql"
	"errors"
)

func (d *Database) RememberDockerComposeProject(connectionID, engineID, project string, config []byte) error {
	_, err := d.DB.Exec(`
		INSERT INTO docker_compose_projects (connection_id, engine_id, name, config)
		VALUES (?, ?, ?, ?)
		ON CONFLICT (connection_id, engine_id, name) DO UPDATE SET config = excluded.config
	`, connectionID, engineID, project, config)
	return err
}

func (d *Database) DockerComposeProject(connectionID, engineID, project string) ([]byte, error) {
	var config []byte
	err := d.DB.QueryRow(`
		SELECT config FROM docker_compose_projects WHERE connection_id = ? AND engine_id = ? AND name = ?
	`, connectionID, engineID, project).Scan(&config)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return config, err
}

func (d *Database) DockerComposeProjects(connectionID, engineID string) ([]string, error) {
	rows, err := d.DB.Query(`
		SELECT name FROM docker_compose_projects WHERE connection_id = ? AND engine_id = ? ORDER BY name
	`, connectionID, engineID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var projects []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		projects = append(projects, name)
	}
	return projects, rows.Err()
}
