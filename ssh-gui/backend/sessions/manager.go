package sessions

import (
	"sync"
	"time"
)

type SessionManager struct {
	mutex    sync.RWMutex
	sessions map[string]*SSHSession
}

func NewSessionManager() *SessionManager {
	return &SessionManager{
		sessions: make(map[string]*SSHSession),
	}
}

func (m *SessionManager) Add(session *SSHSession) {

	m.mutex.Lock()
	defer m.mutex.Unlock()

	m.sessions[session.ID] = session
}

func (m *SessionManager) Get(id string) (*SSHSession, bool) {

	m.mutex.RLock()
	defer m.mutex.RUnlock()

	session, ok := m.sessions[id]

	return session, ok
}

func (m *SessionManager) List() []*SSHSession {

	m.mutex.RLock()
	defer m.mutex.RUnlock()

	result := make([]*SSHSession, 0)

	for _, session := range m.sessions {
		result = append(result, session)
	}

	return result
}

func (m *SessionManager) Remove(id string, graceful bool) error {
	m.mutex.Lock()
	session, ok := m.sessions[id]
	delete(m.sessions, id)
	m.mutex.Unlock()

	if !ok {
		return nil
	}

	if graceful && session.ShellDone != nil {
		session.waitForShellExit()
	}

	if session.Client != nil {
		_ = session.Client.Close()
	}
	if session.SFTP != nil {
		_ = session.SFTP.Close()
	}
	if session.Session != nil {
		_ = session.Session.Close()
	}

	if session.LocalTerminal != nil {
		_ = session.LocalTerminal.Close()
	} else if session.Pty != nil {
		_ = session.Pty.Close()
	} else if session.Stdin != nil {
		_ = session.Stdin.Close()
	}

	if session.Command != nil && session.Command.Process != nil {
		_ = session.Command.Process.Kill()
	}

	return nil
}

func (s *SSHSession) waitForShellExit() {
	select {
	case <-s.ShellDone:
		return
	default:
	}

	// Ctrl+D at an idle prompt lets the shell exit and save its history.
	go func() {
		_, _ = s.Stdin.Write([]byte{0x04})
	}()

	timer := time.NewTimer(2 * time.Second)
	defer timer.Stop()
	select {
	case <-s.ShellDone:
	case <-timer.C:
	}
}
