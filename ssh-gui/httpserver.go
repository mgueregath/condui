package main

import (
	"bufio"
	"bytes"
	_ "embed"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	neturl "net/url"
	"regexp"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"

	"ssh-gui/backend/dbmanager"
	"ssh-gui/backend/weblog"
)

var ansiRegex = regexp.MustCompile(`\x1b\[[0-9;]*[A-Za-z]`)

func (a *App) startDockerLogServer() {
	mux := http.NewServeMux()
	mux.HandleFunc("/", a.handleLogViewer)
	mux.HandleFunc("/stream", a.handleLogStream)
	if dbmanager.Enabled {
		mux.HandleFunc("/db", a.handleDbExplorer)
		if assets, err := dbmanager.AssetsFS(); err == nil {
			if sub, err := fs.Sub(assets, "assets"); err == nil {
				mux.Handle("/assets/", http.StripPrefix("/assets/", http.FileServer(http.FS(sub))))
			}
		}
		mux.HandleFunc("/db-api/connect", a.handleDbApiConnect)
		mux.HandleFunc("/db-api/disconnect", a.handleDbApiDisconnect)
		mux.HandleFunc("/db-api/databases", a.handleDbApiDatabases)
		mux.HandleFunc("/db-api/schemas", a.handleDbApiSchemas)
		mux.HandleFunc("/db-api/tables", a.handleDbApiTables)
		mux.HandleFunc("/db-api/columns", a.handleDbApiColumns)
		mux.HandleFunc("/db-api/indexes", a.handleDbApiIndexes)
		mux.HandleFunc("/db-api/foreignkeys", a.handleDbApiForeignKeys)
		mux.HandleFunc("/db-api/query", a.handleDbApiQuery)
		mux.HandleFunc("/db-api/credentials", a.handleDbApiCredentials)
		mux.HandleFunc("/kv-api/databases", a.handleDbApiKVDatabases)
		mux.HandleFunc("/kv-api/keys", a.handleDbApiKVKeys)
		mux.HandleFunc("/kv-api/value", a.handleDbApiKVValue)
	}
	for port := 9091; port <= 9110; port++ {
		srv := &http.Server{Addr: fmt.Sprintf("127.0.0.1:%d", port), Handler: mux}
		ln, err := net.Listen("tcp", srv.Addr)
		if err != nil {
			continue
		}
		a.logServerPort = port
		srv.Serve(ln)
		return
	}
}

func (a *App) handleLogViewer(w http.ResponseWriter, r *http.Request) {
	name := r.URL.Query().Get("name")
	session := r.URL.Query().Get("session")
	container := r.URL.Query().Get("container")
	html := weblog.RenderLogViewerHTML(name, session, container)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Write([]byte(html))
}

func (a *App) handleLogStream(w http.ResponseWriter, r *http.Request) {
	sessionID := r.URL.Query().Get("session")
	containerID := r.URL.Query().Get("container")

	session, ok := a.sessionManager.Get(sessionID)
	if !ok {
		http.Error(w, "session not found", http.StatusNotFound)
		return
	}

	cmdSession, err := session.Client.NewSession()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer cmdSession.Close()

	stdout, err := cmdSession.StdoutPipe()
	if err != nil {
		cmdSession.Close()
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if err := cmdSession.Start(fmt.Sprintf("docker logs -f --tail=500 %s 2>&1", containerID)); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:9091")

	flusher, canFlush := w.(http.Flusher)
	ctx := r.Context()

	lineCleaner := strings.NewReplacer("\r", "")
	scanner := bufio.NewScanner(stdout)
	for scanner.Scan() {
		select {
		case <-ctx.Done():
			return
		default:
		}

		line := scanner.Text()
		// Remove CR characters
		line = lineCleaner.Replace(line)
		// Remove ANSI escape sequences
		line = ansiRegex.ReplaceAllString(line, "")

		fmt.Fprintf(w, "data: %s\n\n", strings.ReplaceAll(line, "\n", " "))
		if canFlush {
			flusher.Flush()
		}
	}
	fmt.Fprintf(w, "data: __END__\n\n")
	if canFlush {
		flusher.Flush()
	}
}

// DockerLogURL devuelve la URL del visor de logs de un contenedor. En Android no
// existen ventanas nativas adicionales, así que el frontend la muestra dentro de
// la app; en escritorio la usa OpenDockerLogWindow.
func (a *App) DockerLogURL(sessionID string, containerID string, containerName string) (string, error) {
	if a.logServerPort == 0 {
		return "", fmt.Errorf("servidor de logs no iniciado")
	}
	return fmt.Sprintf("http://127.0.0.1:%d/?session=%s&container=%s&name=%s",
		a.logServerPort,
		neturl.QueryEscape(sessionID),
		neturl.QueryEscape(containerID),
		neturl.QueryEscape(containerName),
	), nil
}

// DbExplorerURL devuelve la URL del explorador de bases de datos.
func (a *App) DbExplorerURL(sessionID, dbType string, port int) (string, error) {
	if !dbmanager.Enabled {
		return "", dbmanager.ErrNotAvailable
	}
	if a.logServerPort == 0 {
		return "", fmt.Errorf("servidor no iniciado")
	}
	return fmt.Sprintf("http://127.0.0.1:%d/db?session=%s&type=%s&port=%d",
		a.logServerPort,
		neturl.QueryEscape(sessionID),
		neturl.QueryEscape(dbType),
		port,
	), nil
}

// SqliteExplorerURL devuelve la URL del explorador para un archivo SQLite remoto.
func (a *App) SqliteExplorerURL(sessionID, remotePath string) (string, error) {
	if !dbmanager.Enabled {
		return "", dbmanager.ErrNotAvailable
	}
	if a.logServerPort == 0 {
		return "", fmt.Errorf("servidor no iniciado")
	}
	return fmt.Sprintf("http://127.0.0.1:%d/db?session=%s&type=sqlite&path=%s",
		a.logServerPort, neturl.QueryEscape(sessionID), neturl.QueryEscape(remotePath)), nil
}

// OpenDockerLogWindow abre los logs del contenedor en una ventana del navegador del sistema
func (a *App) OpenDockerLogWindow(sessionID string, containerID string, containerName string) error {
	url, err := a.DockerLogURL(sessionID, containerID, containerName)
	if err != nil {
		return err
	}
	window := application.Get().Window.NewWithOptions(application.WebviewWindowOptions{
		URL:   url,
		Title: containerName,
	})
	window.Show()

	return nil
}

// OpenDbExplorerWindow abre el explorador de BD en una ventana del navegador del sistema
func (a *App) OpenDbExplorerWindow(sessionID, dbType string, port int) error {
	url, err := a.DbExplorerURL(sessionID, dbType, port)
	if err != nil {
		return err
	}
	window := application.Get().Window.NewWithOptions(application.WebviewWindowOptions{
		URL:       url,
		Title:     fmt.Sprintf("DB Explorer - %s:%d", dbType, port),
		Width:     1400,
		Height:    900,
		MinWidth:  1000,
		MinHeight: 700,
	})
	window.Show()

	return nil
}

// OpenSqliteExplorerWindow opens a remote SQLite file in the database explorer.
func (a *App) OpenSqliteExplorerWindow(sessionID, remotePath string) error {
	url, err := a.SqliteExplorerURL(sessionID, remotePath)
	if err != nil {
		return err
	}
	window := application.Get().Window.NewWithOptions(application.WebviewWindowOptions{
		URL: url, Title: fmt.Sprintf("DB Explorer - %s", remotePath),
		Width: 1400, Height: 900, MinWidth: 1000, MinHeight: 700,
	})
	window.Show()
	return nil
}

//go:embed frontend/src/services/tooltips.js
var tooltipScript string

//go:embed frontend/src/styles/tooltips.css
var tooltipStyles string

func (a *App) handleDbExplorer(w http.ResponseWriter, r *http.Request) {
	sessionID := r.URL.Query().Get("session")
	dbType := r.URL.Query().Get("type")
	portStr := r.URL.Query().Get("port")
	remotePath := r.URL.Query().Get("path")
	if portStr == "" {
		portStr = "0"
	}
	apiBase := fmt.Sprintf("http://127.0.0.1:%d", a.logServerPort)

	html, err := dbmanager.RenderIndexHTML(sessionID, dbType, portStr, remotePath, apiBase)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	assets := "<style>" + tooltipStyles + "</style>\n" +
		`<script type="module">` + tooltipScript +
		"\ninstallTooltips({ nativeButtonTitles: true });\n</script>\n"
	w.Write(bytes.Replace(html, []byte("</head>"), []byte(assets+"</head>"), 1))
}
