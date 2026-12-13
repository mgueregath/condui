package main

import (
	"ssh-gui/backend/models"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func (a *App) CreateFolder(
	name string,
) error {

	_, err :=
		a.database.CreateFolder(
			name,
		)

	if err != nil {
		return err
	}

	a.triggerBackgroundSync()
	a.emitTunnelsChanged()
	return nil
}

func (a *App) GetFolders() (
	[]models.Folder,
	error,
) {

	return a.database.GetFolders()

}

// GetConnections returns all connections with passwords redacted.
// The frontend never receives plaintext passwords.
func (a *App) GetConnections() (
	[]models.Connection,
	error,
) {

	connections, err := a.database.GetConnections()
	if err != nil {
		return nil, err
	}

	for i := range connections {
		redactConnection(&connections[i])
	}

	return connections, nil
}

// CreateConnection encrypts the password/passphrase before persisting them.
func (a *App) CreateConnection(
	connection models.Connection,
) error {
	if err := a.validateConnection(&connection); err != nil {
		return err
	}

	if connection.Password != nil && *connection.Password != "" {
		key := a.getMasterKey()
		if key == nil {
			// If vault is not set up yet, store plaintext (migration path)
			// Once vault is set up, all new passwords will be encrypted
		} else {
			enc, err := encryptConnectionPassword(*connection.Password, key)
			if err != nil {
				return err
			}
			connection.Password = &enc
		}
	}

	if connection.Passphrase != nil && *connection.Passphrase != "" {
		key := a.getMasterKey()
		if key != nil {
			enc, err := encryptConnectionPassword(*connection.Passphrase, key)
			if err != nil {
				return err
			}
			connection.Passphrase = &enc
		}
	}

	if err := a.encryptRDP(&connection, nil); err != nil {
		return err
	}
	if err := a.encryptVNC(&connection, nil); err != nil {
		return err
	}
	err := a.database.CreateConnection(&connection)
	if err != nil {
		return err
	}

	// Background sync if logged in
	a.triggerBackgroundSync()
	a.emitTunnelsChanged()
	return nil
}

// UpdateConnection encrypts the password/passphrase before updating.
func (a *App) UpdateConnection(
	connection models.Connection,
) error {

	stored, err := a.database.GetConnectionByID(connection.ID)
	if err != nil {
		return err
	}
	if err := a.validateConnection(&connection); err != nil {
		return err
	}
	existing := stored

	// If password is nil (redacted from frontend), preserve the stored password
	if connection.Password == nil {
		connection.Password = existing.Password
	} else if *connection.Password != "" {
		key := a.getMasterKey()
		if key != nil && !isConnectionEncrypted(*connection.Password) {
			enc, err := encryptConnectionPassword(*connection.Password, key)
			if err != nil {
				return err
			}
			connection.Password = &enc
		}
	}

	// Same redact/encrypt treatment for the private-key passphrase.
	if connection.Passphrase == nil {
		connection.Passphrase = existing.Passphrase
	} else if *connection.Passphrase != "" {
		key := a.getMasterKey()
		if key != nil && !isConnectionEncrypted(*connection.Passphrase) {
			enc, err := encryptConnectionPassword(*connection.Passphrase, key)
			if err != nil {
				return err
			}
			connection.Passphrase = &enc
		}
	}

	if err := a.encryptRDP(&connection, stored); err != nil {
		return err
	}
	if err := a.encryptVNC(&connection, stored); err != nil {
		return err
	}
	if err := a.validateConnection(&connection); err != nil {
		return err
	}
	err = a.database.UpdateConnection(&connection)
	if err != nil {
		return err
	}

	a.triggerBackgroundSync()
	a.emitTunnelsChanged()
	return nil
}

func (a *App) DeleteConnection(
	id string,
) error {

	err := a.database.DeleteConnection(id)
	if err != nil {
		return err
	}

	a.triggerBackgroundSync()
	a.emitTunnelsChanged()
	return nil
}

func (a *App) UpdateFolder(
	id string,
	name string,
) error {

	err := a.database.UpdateFolder(
		id,
		name,
	)
	if err != nil {
		return err
	}

	a.triggerBackgroundSync()
	a.emitTunnelsChanged()
	return nil
}

func (a *App) DeleteFolder(
	id string,
) error {

	err := a.database.DeleteFolder(
		id,
	)
	if err != nil {
		return err
	}

	a.triggerBackgroundSync()
	a.emitTunnelsChanged()
	return nil
}

// GetConnectionByID returns a connection with password redacted (use ConnectSSH to connect).
func (a *App) GetConnectionByID(
	id string,
) (*models.Connection, error) {

	conn, err := a.database.GetConnectionByID(id)
	if err != nil {
		return nil, err
	}

	redactConnection(conn)
	return conn, nil
}

// triggerBackgroundSync triggers an async sync if the user is logged in and vault is unlocked.
func (a *App) triggerBackgroundSync() {
	if !a.accountManager.IsLoggedIn() {
		return
	}
	key := a.getMasterKey()
	if key == nil {
		return
	}
	go func() {
		app := application.Get()
		if app != nil {
			app.Event.Emit("device-sync", "running")
		}
		err := a.SyncNow()
		if app != nil {
			status := "complete"
			if err != nil {
				status = "failed"
			}
			app.Event.Emit("device-sync", status)
		}
	}()
}
