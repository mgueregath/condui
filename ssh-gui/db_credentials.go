package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"

	"ssh-gui/backend/account"
	"ssh-gui/backend/dbmanager"
)

// Session IDs change on reconnect. Resolve the saved SSH profile on the host.
func (a *App) dbCredentialScope(sessionID, engine string, port int) (string, error) {
	s, ok := a.sessionManager.Get(sessionID)
	if !ok || s.Client == nil || s.ConnectionID == "" || engine == "" || port < 1 || port > 65535 {
		return "", fmt.Errorf("invalid SSH session or database")
	}
	return fmt.Sprintf("navoro:%s:%s:%d", s.ConnectionID, dbmanager.NormalizeDbType(engine), port), nil
}

func (a *App) readDBCredentials(scope string) (*dbmanager.Cred, error) {
	a.masterKeyMu.RLock()
	defer a.masterKeyMu.RUnlock()
	if len(a.masterKey) == 0 {
		return nil, fmt.Errorf("vault locked")
	}
	var encrypted string
	err := a.database.DB.QueryRow("SELECT value FROM settings WHERE key = ?", scope).Scan(&encrypted)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	raw, err := account.DecryptField(a.masterKey, encrypted)
	if err != nil {
		return nil, err
	}
	var cred dbmanager.Cred
	if err := json.Unmarshal([]byte(raw), &cred); err != nil {
		return nil, err
	}
	return &cred, nil
}

func (a *App) updateDBCredentials(scope string, remember bool, cred dbmanager.Cred) error {
	a.masterKeyMu.RLock()
	defer a.masterKeyMu.RUnlock()
	if len(a.masterKey) == 0 {
		return fmt.Errorf("vault locked")
	}
	if !remember {
		_, err := a.database.DB.Exec("DELETE FROM settings WHERE key = ?", scope)
		return err
	}
	raw, err := json.Marshal(cred)
	if err != nil {
		return err
	}
	encrypted, err := account.EncryptField(a.masterKey, string(raw))
	if err != nil {
		return err
	}
	return a.database.SetSetting(scope, encrypted)
}

// The webview receives the username and a flag, never the saved password.
func (a *App) handleDbApiCredentials(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	q := r.URL.Query()
	port, _ := strconv.Atoi(q.Get("port"))
	scope, err := a.dbCredentialScope(q.Get("session"), q.Get("type"), port)
	if err != nil {
		jsonErr(w, err.Error(), http.StatusBadRequest)
		return
	}
	switch r.Method {
	case http.MethodGet:
		cred, err := a.readDBCredentials(scope)
		if err != nil {
			jsonErr(w, "Cannot read database credentials", http.StatusForbidden)
			return
		}
		if cred == nil {
			jsonOK(w, map[string]bool{"saved": false})
			return
		}
		jsonOK(w, map[string]any{"saved": true, "user": cred.User})
	case http.MethodDelete:
		if err := a.updateDBCredentials(scope, false, dbmanager.Cred{}); err != nil {
			jsonErr(w, "Cannot forget database credentials", http.StatusForbidden)
			return
		}
		jsonOK(w, map[string]bool{"ok": true})
	default:
		jsonErr(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}
