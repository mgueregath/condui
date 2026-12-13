import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import "@xterm/xterm/css/xterm.css";
import ConduiLogo from "./components/common/ConduiLogo";
import { FaChevronLeft, FaCheck, FaCopy, FaEraser, FaExclamationTriangle, FaFolder, FaInbox, FaPaste, FaTimes, FaUser, FaTerminal, FaPlus } from "react-icons/fa";

import { Events } from "@wailsio/runtime";
import RemoteFileTree from "./components/files/RemoteFileTree";
import {
  AcceptShare,
  CancelConnect,
  CancelShare,
  CloseSession,
  ConnectSSH,
  ConnectSSHVia,
  StartLocalTerminal,
  SendInput,
  ResizeTerminal,
  CreateFolder,
  CreateConnection,
  UpdateFolder,
  UpdateConnection,
  DeleteConnection,
  DeleteFolder,
  UploadFile,
  EditTunnel,
  ApproveHostKey,
  GetAccountStatus,
  GetFeatures,
  GetIncomingShares,
  ReconcileSharedConnections,
  SyncNow,
  UploadDroppedFile,
} from "../bindings/ssh-gui/app";

import { hasAccess, protocols, isDesktop, defaultProtocol, connectionKey } from "./components/connections/connectionForm";
import RDPView from "./components/rdp/RDPView";
import { connectRDP, closeRDP } from "./services/rdp";
import VNCView from "./components/vnc/VNCView";
import { connectVNC, connectNoVNC, closeVNC } from "./services/vnc";
import VaultUnlock from "./components/account/VaultUnlock";
import AccountModal from "./components/account/AccountModal";
import ShareModal from "./components/account/ShareModal";
import UnlockPendingConnectionModal from "./components/connections/UnlockPendingConnectionModal";

import { isPhone, useIsPhone } from "./platform";
import MobileNav from "./components/MobileNav";
import useRemoteAvailability from "./hooks/useRemoteAvailability";
import useSystemStats from "./hooks/useSystemStats";
import InAppWindowHost, { InAppWindowTabs } from "./components/InAppWindow";
import { activateInAppWindow, closeSessionWindows } from "./inAppWindow";
import MobileResources from "./components/MobileResources";
import { BsThreeDots } from "react-icons/bs";
import { GrRefresh } from "react-icons/gr";
import { MdUploadFile } from "react-icons/md";
import { FaLevelUpAlt, FaRedoAlt } from "react-icons/fa";
import { TiFlashOutline } from "react-icons/ti";

import TabBar from "./components/TabBar";
import BottomPanel from "./components/BottomPanel";
import ResourceBar from "./components/ResourceBar";
import { useConnections } from "./hooks/useConnections";
import Modal from "./components/common/Modal";
import ResponseMessage from "./components/common/ResponseMessage";
import { responseError } from "./components/common/responseError";
import AlertModal from "./components/common/AlertModal";
import ConnectionNode from "./components/connections/ConnectionNode";
import FolderNode from "./components/connections/FolderNode";
import FolderModal from "./components/connections/FolderModal";
import ConnectionModal from "./components/connections/ConnectionModal";
import AssignFolderModal from "./components/connections/AssignFolderModal";
import ContextMenu from "./components/connections/ContextMenu";
import "./components/Layout.css";
import { useTranslation } from "react-i18next";
import { LuPlus } from "react-icons/lu";

function PendingInviteNode({ invite, accepting, onAccept, onDecline }) {
  const { t } = useTranslation();
  return (
    <div className="drawer-conn-item pending-invite-item">
      <div className="conn-status">
        <span className="pending-invite-dot">
          <FaInbox />
        </span>
      </div>

      <div className="conn-info">
        <div className="conn-name">{t("app.sharedConnection")}</div>
        <div className="conn-host">
          {invite.ownerEmail || t("app.unknownSender")} · {invite.permissions === "write" ? t("app.readWrite") : t("app.readOnly")}
        </div>
      </div>

      <div className={`conn-actions ${accepting ? "connecting" : ""}`}>
        <button
          className="conn-action-btn"
          aria-label={t("app.acceptInvitation")}
          data-tooltip={t("app.acceptInvitation")}
          disabled={accepting}
          onClick={(e) => {
            e.stopPropagation();
            onAccept(invite);
          }}
        >
          {accepting ? <span className="conn-loader" /> : <FaCheck />}
        </button>
        <button
          className="conn-action-btn delete"
          aria-label={t("app.declineInvitation")}
          data-tooltip={t("app.declineInvitation")}
          disabled={accepting}
          onClick={(e) => {
            e.stopPropagation();
            onDecline(invite);
          }}
        >
          <FaTimes />
        </button>
      </div>
    </div>
  );
}

function LeftSidebar({
  tabs,
  folders,
  connections,
  pendingInvites,
  acceptingInviteId,
  connectingIds,
  expandedFolders,
  onToggleFolder,
  onOpenConnection,
  onCancelConnect,
  onNewConnection,
  onNewFolder,
  onEditConnection,
  onDeleteConnection,
  onAssignFolder,
  onEditFolder,
  onDeleteFolder,
  onShareConnection,
  onConnectVia,
  onUnlockPendingConnection,
  onAcceptInvite,
  onDeclineInvite,
  onOpenAccount,
  accountStatus,
  syncing,
  activeSessionId,
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [emptyCtx, setEmptyCtx] = useState(null);
  const connectedTabs = tabs.filter((tab) => !tab.disconnected);

  const handleEmptyAreaContextMenu = (e) => {
    if (e.target === e.currentTarget) {
      e.preventDefault();
      setEmptyCtx({ x: e.clientX, y: e.clientY });
    }
  };

  const filtered = connections.filter(
    (c) => !search || c.name?.toLowerCase().includes(search.toLowerCase()),
  );
  const filteredInvites = pendingInvites.filter((invite) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      invite.ownerEmail?.toLowerCase().includes(q) ||
      invite.permissions?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="sidebar-container">
      <div className="sidebar">
        <div className="sidebar-header">
          <span className="sidebar-title">{t("app.connections")}</span>
          <div className="sidebar-header-actions">
            <button
              className="sidebar-icon-btn"
              aria-label={t("app.newConnection")}
              data-tooltip={t("app.newConnection")}
              onClick={onNewConnection}
            >
              <LuPlus />
            </button>
            <button
              className="sidebar-icon-btn"
              aria-label={t("app.newFolder")}
              data-tooltip={t("app.newFolder")}
              onClick={onNewFolder}
            >
              <FaFolder />
            </button>
          </div>
        </div>

        <input
          className="sidebar-search"
          placeholder={t("app.searchConnections")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div
          className="sidebar-list"
          onContextMenu={handleEmptyAreaContextMenu}
        >
          {filteredInvites.length > 0 && (
            <FolderNode
              folder={{ id: "__pending_invites", name: t("app.pendingInvitations") }}
              expanded={expandedFolders.includes("__pending_invites")}
              onToggle={onToggleFolder}
              virtual
            >
              {filteredInvites.map((invite) => (
                <PendingInviteNode
                  key={invite.id}
                  invite={invite}
                  accepting={acceptingInviteId === invite.id}
                  onAccept={onAcceptInvite}
                  onDecline={onDeclineInvite}
                />
              ))}
            </FolderNode>
          )}

          {folders.map((folder) => {
            const fConns = filtered.filter((c) => c.folderId === folder.id);
            if (fConns.length === 0 && search) return null;
            return (
              <FolderNode
                key={folder.id}
                folder={folder}
                expanded={expandedFolders.includes(folder.id)}
                onToggle={onToggleFolder}
                onEdit={onEditFolder}
                onDelete={onDeleteFolder}
              >
                {fConns.map((c) => (
                  <ConnectionNode
                    key={c.id}
                    connection={{
                      ...c,
                      online: connectedTabs.filter((tab) => tab.connectionId === c.id).length,
                    }}
                    connecting={protocols.some(protocol => !!connectingIds[connectionKey(c.id, protocol)])}
                    connectingProtocols={Object.fromEntries(protocols.map(protocol => [protocol, !!connectingIds[connectionKey(c.id, protocol)]]))}
                    connections={connections}
                    folders={folders}
                    onOpen={onOpenConnection}
                    onCancelConnect={onCancelConnect}
                    onEdit={onEditConnection}
                    onDelete={onDeleteConnection}
                    onAssignFolder={onAssignFolder}
                    onShare={accountStatus?.loggedIn ? onShareConnection : undefined}
                    onConnectVia={accountStatus?.tier === "pro" ? onConnectVia : undefined}
                    onUnlockPending={onUnlockPendingConnection}
                  />
                ))}
              </FolderNode>
            );
          })}

          {filtered.filter((c) => !c.folderId || c.folderId === "").length >
            0 && (
            <div className="sidebar-group">
              {folders.length > 0 && (
                <div className="sidebar-group-label">{t("app.ungrouped")}</div>
              )}
              {filtered
                .filter((c) => !c.folderId || c.folderId === "")
                .map((c) => (
                  <ConnectionNode
                    key={c.id}
                    connection={{
                      ...c,
                      online: connectedTabs.filter((tab) => tab.connectionId === c.id).length,
                    }}
                    connecting={protocols.some(protocol => !!connectingIds[connectionKey(c.id, protocol)])}
                    connectingProtocols={Object.fromEntries(protocols.map(protocol => [protocol, !!connectingIds[connectionKey(c.id, protocol)]]))}
                    connections={connections}
                    folders={folders}
                    onOpen={onOpenConnection}
                    onCancelConnect={onCancelConnect}
                    onEdit={onEditConnection}
                    onDelete={onDeleteConnection}
                    onAssignFolder={onAssignFolder}
                    onShare={accountStatus?.loggedIn ? onShareConnection : undefined}
                    onConnectVia={accountStatus?.tier === "pro" ? onConnectVia : undefined}
                    onUnlockPending={onUnlockPendingConnection}
                  />
                ))}
            </div>
          )}

          {filtered.length === 0 && filteredInvites.length === 0 && (
            <div
              style={{
                padding: "24px 12px",
                textAlign: "center",
                color: "var(--text-muted)",
                fontSize: "12px",
              }}
            >
              {search ? t("app.noResults") : t("app.noConnections")}
            </div>
          )}
        </div>

        {emptyCtx && (
          <ContextMenu
            x={emptyCtx.x}
            y={emptyCtx.y}
            items={[
              { icon: <LuPlus />, label: t("app.newConnection"), onClick: onNewConnection },
              { icon: <FaFolder />, label: t("app.newFolder"), onClick: onNewFolder },
            ]}
            onClose={() => setEmptyCtx(null)}
          />
        )}

      </div>

      {syncing && (
        <div className="sidebar-footer" role="status">
          {t("account.syncing")}
        </div>
      )}
    </div>
  );
}

function App() {
  const { t } = useTranslation();
  const terminalRef = useRef(null);
  const termRef = useRef(null);
  const terminalsRef = useRef(new Map());
  const attachedSessionRef = useRef(null);
  const fileTreeRef = useRef(null);
  const syncInFlightRef = useRef(null);
  const [pendingSyncs, setPendingSyncs] = useState(0);

  const [tabs, setTabs] = useState([]);
  const [activeTab, setActiveTab] = useState(null);
  // Phone layout only (see mobile.css): one full-screen view at a time, picked
  // from the bottom nav: connections | terminal | resources | files | panel tab id.
  const phone = useIsPhone();
  const [mobileView, setMobileView] = useState("terminal");
  const [fileTreePaths, setFileTreePaths] = useState({});
  const [connectingIds, setConnectingIds] = useState({});
  const updateConnecting = (id, pending) => {
    setConnectingIds((prev) => {
      const next = { ...prev };
      const count = (next[id] || 0) + (pending ? 1 : -1);
      if (count > 0) next[id] = count;
      else delete next[id];
      return next;
    });
  };
  const [connectionChoice, setConnectionChoice] = useState(null);
  // Phones: leaving a connection means closing it; ask first.
  const [disconnectTarget, setDisconnectTarget] = useState(null);
  const [sshError, setSshError] = useState(null);
  const [connectionError, setConnectionError] = useState(null);
  const [alertModal, setAlertModal] = useState(null);
  const showAlert = (message, title = t("app.notice")) =>
    setAlertModal({ title, message });
  const { folders, connections, reload } = useConnections();

  // Vault & account state
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountStatus, setAccountStatus] = useState(null);
  const [updateRelease, setUpdateRelease] = useState(null); // non-null while a newer version is available
  const [shareTarget, setShareTarget] = useState(null); // connection to share
  const [unlockPendingTarget, setUnlockPendingTarget] = useState(null); // connections needing origin vault password
  const [pendingInvites, setPendingInvites] = useState([]);
  const [acceptingInviteId, setAcceptingInviteId] = useState(null);
  const [expandedFolders, setExpandedFolders] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteFolderTarget, setDeleteFolderTarget] = useState(null);
  const [deleteFolderBusy, setDeleteFolderBusy] = useState(false);
  const [deleteFolderError, setDeleteFolderError] = useState("");
  const [declineInviteTarget, setDeclineInviteTarget] = useState(null);
  const [terminalContextMenu, setTerminalContextMenu] = useState(null);
  const [features, setFeatures] = useState({});

  useEffect(() => {
    GetFeatures()
      .then(setFeatures)
      .catch(() => {});
  }, []);

  useEffect(() => {
    // Allow native context menu in development mode
    if (import.meta.env.DEV) return;

    const preventNativeContextMenu = (event) => event.preventDefault();
    document.addEventListener("contextmenu", preventNativeContextMenu);

    return () => {
      document.removeEventListener("contextmenu", preventNativeContextMenu);
    };
  }, []);

  const focusTerminal = () => {
    window.requestAnimationFrame(() => {
      termRef.current?.focus();
    });
  };

  const copyTerminalSelection = () => {
    const selection = termRef.current?.getSelection();
    if (selection) navigator.clipboard.writeText(selection).catch(() => {});
    focusTerminal();
  };

  const pasteIntoTerminal = () => {
    navigator.clipboard
      .readText()
      .then((text) => termRef.current?.paste(text))
      .catch(() => {});
    focusTerminal();
  };

  const clearTerminal = () => {
    if (!activeTab || !termRef.current) return;
    termRef.current.clear();
    focusTerminal();
  };

  // Host key verification
  const [hostKeyPrompt, setHostKeyPrompt] = useState(null);

  const refreshAccountStatus = async () => {
    try {
      const s = await GetAccountStatus();
      setAccountStatus(s);
    } catch (_) {}
  };

  const syncDevices = () => {
    if (syncInFlightRef.current) return syncInFlightRef.current;

    setPendingSyncs((pending) => pending + 1);
    syncInFlightRef.current = (async () => {
      try {
        await SyncNow();
        await reload();
        await refreshAccountStatus();
      } finally {
        syncInFlightRef.current = null;
        setPendingSyncs((pending) => pending - 1);
      }
    })();
    return syncInFlightRef.current;
  };

  useEffect(() => {
    return Events.On("device-sync", async ({ data }) => {
      if (data === "running") {
        setPendingSyncs((pending) => pending + 1);
        return;
      }

      try {
        if (data === "complete") await reload();
      } catch (err) {
        console.error("Failed to reload synced connections", err);
      } finally {
        setPendingSyncs((pending) => Math.max(0, pending - 1));
      }
    });
  }, [reload]);

  const refreshPendingInvites = async () => {
    if (!accountStatus?.loggedIn) {
      setPendingInvites([]);
      return;
    }
    try {
      const shares = await GetIncomingShares();
      setPendingInvites((shares || []).filter((share) => share.status === "pending"));

      // GetIncomingShares already excludes revoked/deleted shares, so any
      // locally imported connection whose share id isn't in this list had
      // its access pulled by the owner.
      const activeShareIds = (shares || []).map((share) => share.id);
      await ReconcileSharedConnections(activeShareIds);
      await reload();
    } catch (err) {
      console.error("Failed to refresh share invitations", err);
    }
  };

  const rememberFileTreePath = (sessionId, path) => {
    setFileTreePaths((prev) => {
      if (prev[sessionId] === path) return prev;
      return { ...prev, [sessionId]: path };
    });
  };

  useEffect(() => {
    if (vaultUnlocked) refreshAccountStatus();
  }, [vaultUnlocked]);

  useEffect(() => {
    if (!vaultUnlocked || !accountStatus?.loggedIn) {
      setPendingInvites([]);
      return;
    }

    refreshPendingInvites();
    const timer = window.setInterval(refreshPendingInvites, 30000);
    return () => window.clearInterval(timer);
  }, [vaultUnlocked, accountStatus?.loggedIn]);

  useEffect(() => {
    if (pendingInvites.length === 0) return;
    setExpandedFolders((prev) =>
      prev.includes("__pending_invites") ? prev : [...prev, "__pending_invites"],
    );
  }, [pendingInvites.length]);

  useEffect(() => {
    if (!vaultUnlocked || accountStatus?.tier !== "pro") return;

    const runProSync = async () => {
      try {
        await syncDevices();
      } catch (err) {
        console.error("Pro sync check failed", err);
      }
    };

    const timer = window.setInterval(runProSync, 60000);
    return () => window.clearInterval(timer);
  }, [vaultUnlocked, accountStatus?.tier]);

  useEffect(() => {
    const unsub = Events.On("session-disconnected", (event) => {
      const payload = event.data;
      setTabs((prev) =>
        prev.map((t) =>
          t.id === payload.sessionId ? { ...t, disconnected: true } : t,
        ),
      );
    });
    return () => unsub();
  }, []);

  // Host key verification event
  useEffect(() => {
    const unsub = Events.On("host-key-verify", (event) => {
      setHostKeyPrompt(event.data);
    });
    return () => unsub();
  }, []);

  // Backend checks GitHub Releases once a day (and once on startup) and
  // emits these; drives the topbar update badge without opening any window.
  useEffect(() => {
    const unsubAvailable = Events.On("wails:updater:update-available", (event) => {
      setUpdateRelease(event.data || {});
    });
    const unsubNone = Events.On("wails:updater:no-update", () => {
      setUpdateRelease(null);
    });
    return () => {
      unsubAvailable();
      unsubNone();
    };
  }, []);

  const handleReconnect = async (tab) => {
    const connection = connections.find((c) => c.id === tab.connectionId);
    if (!connection) return;
    const protocol = tab.type || "ssh";
    updateConnecting(connectionKey(tab.connectionId, protocol), true);
    try {
      const session = await connectSession(connection, protocol);
      const newSessionId = session.id;
      if (session.type === "ssh") {
        setFileTreePaths((prev) => {
          const next = { ...prev };
          if (prev[tab.id]) {
            next[newSessionId] = prev[tab.id];
          }
          delete next[tab.id];
          return next;
        });
        const entry = terminalsRef.current.get(tab.id);
        if (entry) {
          terminalsRef.current.delete(tab.id);
          entry.sessionId = newSessionId;
          terminalsRef.current.set(newSessionId, entry);
          if (attachedSessionRef.current === tab.id) {
            attachedSessionRef.current = newSessionId;
          }
        }
      }
      setTabs((prev) =>
        prev.map((t) =>
          t.id === tab.id
            ? { ...t, ...session, disconnected: false }
            : t,
        ),
      );
      setActiveTab(newSessionId);
    } catch (err) {
      setConnectionError({
        protocol,
        title: t("app.reconnectionFailed"),
        message:
          typeof err === "string" ? err : err?.message || t("app.unableToConnect"),
        connection: tab.title,
      });
    } finally {
      updateConnecting(connectionKey(tab.connectionId, protocol), false);
    }
  };

  const [formBusy, setFormBusy] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [connectionModalOpen, setConnectionModalOpen] = useState(false);
  const [assignFolderModalOpen, setAssignFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState(null);
  const [editingConnection, setEditingConnection] = useState(null);
  const [assigningConnection, setAssigningConnection] = useState(null);

  const openNewConnection = () => {
    setEditingConnection(null);
    setConnectionModalOpen(true);
  };
  const openNewFolder = () => {
    setEditingFolder(null);
    setFolderModalOpen(true);
  };

  const [editor, setEditor] = useState({
    open: false,
    path: "",
    content: "",
    modified: false,
  });

  // Cada sesión conserva su terminal en el mismo contenedor visible de la app.
  // Mantener sus dimensiones al ocultarlo permite que xterm sincronice el scroll.
  const createTerminalInstance = (sessionId) => {
    const container = document.createElement("div");
    container.className = "terminal-session";
    terminalRef.current.appendChild(container);

    const entry = { sessionId, term: null, fitAddon: null, container };

    const term = new Terminal({
      cursorBlink: true,
      convertEol: true,
      allowProposedApi: true,
      theme: {
        background: "#111827",
        foreground: "#c4bde0",
        cursor: "#6366f1",
        black: "#1f2937",
        red: "#f87171",
        green: "#27b65b",
        yellow: "#fcd34d",
        blue: "#3d7cc5",
        magenta: "#c084fc",
        cyan: "#00ddfa",
        white: "#e5e7eb",
        brightBlack: "#374151",
        brightRed: "#f87171",
        brightGreen: "#86efac",
        brightYellow: "#fcd34d",
        brightBlue: "#93c5fd",
        brightMagenta: "#c084fc",
        brightCyan: "#67e8f9",
        brightWhite: "#f9fafb",
      },
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
      fontSize: 12,
      lineHeight: 1.5,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(new WebLinksAddon());
    term.loadAddon(new Unicode11Addon());
    term.open(container);
    term.unicode.activeVersion = "11";

    term.attachCustomKeyEventHandler((event) => {
      const isWindows = navigator.platform.toLowerCase().startsWith("win");
      if (!isWindows || event.type !== "keydown" || !event.ctrlKey || !event.shiftKey) {
        return true;
      }

      if (event.key.toLowerCase() === "c") {
        // Returning false only stops xterm; also cancel the native clipboard action.
        event.preventDefault();
        event.stopPropagation();
        copyTerminalSelection();
        return false;
      }

      if (event.key.toLowerCase() === "v") {
        event.preventDefault();
        event.stopPropagation();
        pasteIntoTerminal();
        return false;
      }

      return true;
    });

    // sessionId se lee desde `entry` (no capturado directamente) para que
    // sobreviva a una reconexión, que reasigna un nuevo sessionId al mismo
    // terminal sin recrear la instancia de xterm.
    term.onData((data) => {
      SendInput(entry.sessionId, data);
    });

    entry.term = term;
    entry.fitAddon = fitAddon;
    terminalsRef.current.set(sessionId, entry);
    return entry;
  };

  // Enruta la salida de cada sesión a su instancia de Terminal persistente,
  // exista o no visible en este momento.
  useEffect(() => {
    const unsubscribe = Events.On("terminal-output", (event) => {
      const payload = event.data;
      const entry = terminalsRef.current.get(payload.sessionId);
      if (entry) entry.term.write(payload.data);
    });
    return () => unsubscribe();
  }, []);

  // Cambia la visibilidad sin desmontar ni mover el viewport de xterm.
  useEffect(() => {
    if (!terminalRef.current) return;

    const prevId = attachedSessionRef.current;
    if (prevId && prevId !== activeTab) {
      const prevEntry = terminalsRef.current.get(prevId);
      if (prevEntry) prevEntry.container.style.visibility = "hidden";
    }

    if (!activeTab || isDesktop(tabs.find(tab => tab.id === activeTab)?.type)) {
      termRef.current = null;
      attachedSessionRef.current = null;
      return;
    }

    const entry = terminalsRef.current.get(activeTab) || createTerminalInstance(activeTab);
    entry.container.style.visibility = "";
    attachedSessionRef.current = activeTab;
    termRef.current = entry.term;

    entry.fitAddon.fit();
    ResizeTerminal(activeTab, entry.term.rows, entry.term.cols);
    focusTerminal();
  }, [activeTab, vaultUnlocked]);

  // Re-ajusta el tamaño del terminal actualmente visible cuando cambia el
  // tamaño de la ventana o del contenedor (p.ej. al aparecer la ResourceBar).
  useEffect(() => {
    if (!terminalRef.current) return;

    const doFit = () => {
      const id = attachedSessionRef.current;
      if (!id) return;
      const entry = terminalsRef.current.get(id);
      if (!entry) return;
      entry.fitAddon.fit();
      ResizeTerminal(id, entry.term.rows, entry.term.cols);
    };

    window.addEventListener("resize", doFit);
    const ro = new ResizeObserver(doFit);
    ro.observe(terminalRef.current);

    return () => {
      window.removeEventListener("resize", doFit);
      ro.disconnect();
    };
  }, [vaultUnlocked]);

  const activeTabData = tabs.find((t) => t.id === activeTab);
  const isLocalActive = activeTabData?.type === "local";
  const isDesktopActive = isDesktop(activeTabData?.type);
  const remoteSessionId = activeTabData?.type === "ssh" && !activeTabData.disconnected ? activeTab : null;
  const dockerAvailable = useRemoteAvailability(remoteSessionId, "main.App.HasContainerRuntime");
  const virtualBoxAvailable = useRemoteAvailability(remoteSessionId, "main.App.IsVirtualBoxAvailable");
  const systemStats = useSystemStats(remoteSessionId);

  // Opening/switching a session returns to the terminal on phones.
  useEffect(() => {
    setMobileView("terminal");
  }, [activeTab, tabs.length]);

  const parseConnectResult = (result) => {
    if (typeof result === "string") {
      return { sessionId: result, homePath: "/" };
    }
    return {
      sessionId: result?.sessionId || result?.SessionID || "",
      homePath: result?.homePath || result?.HomePath || "/",
    };
  };

  // Phones keep a single live session: once a new one is up, the previous
  // ones are closed. (Desktop and tablets are unaffected.)
  const closeOtherSessionsOnPhone = async (keepId) => {
    if (!isPhone()) return;
    for (const old of tabs.filter((t) => t.id !== keepId)) {
      await closeTabResources(old);
    }
  };
  const addTab = (prev, tab) => (isPhone() ? [tab] : [...prev, tab]);

  const connectSession = async (connection, protocol = defaultProtocol(connection)) => {
    if (!hasAccess(connection, protocol)) throw new Error(t("connection.access.unavailable"));
    if (protocol === "rdp") {
      const result = await connectRDP(connection.id);
      return { id: result.sessionId, type: "rdp" };
    }
    if (protocol === "vnc" || protocol === "novnc") {
      const result = await (protocol === "novnc" ? connectNoVNC : connectVNC)(connection.id);
      return { id: result.sessionId, type: protocol, url: result.url, token: result.token };
    }
    const result = parseConnectResult(await ConnectSSH(connection.id));
    return { id: result.sessionId, type: "ssh", homePath: result.homePath };
  };

  const handleOpenConnection = async (c, forceNew = false, protocol = defaultProtocol(c)) => {
    const existing = tabs.find((t) => t.connectionId === c.id && (t.type || "ssh") === protocol);

    // On phones, tapping the connection that is already open just returns to it.
    if (existing && isPhone()) {
      setActiveTab(existing.id);
      return;
    }

    if (existing && !forceNew) {
      setConnectionChoice({
        connection: c,
        protocol,
        session: existing,
      });

      return;
    }

    updateConnecting(connectionKey(c.id, protocol), true);

    try {
      const session = await connectSession(c, protocol);

      await closeOtherSessionsOnPhone(session.id);
      setTabs((prev) => addTab(prev, {
        ...session,
        connectionId: c.id,
        title: c.name,
        color: c.color,
      }));

      setActiveTab(session.id);
    } catch (err) {
      const message =
        typeof err === "string" ? err : err?.message || t("app.unableToConnect");

      if (!/cancel/i.test(message)) {
        setConnectionError({
          title: t("app.connectionFailed"),
          message,
          connection: c.name,
          protocol,
        });
      }
    } finally {
      updateConnecting(connectionKey(c.id, protocol), false);
    }
  };

  const handleCancelConnect = (c, protocol) => {
    if (protocol) CancelConnect(connectionKey(c.id, protocol));
    else protocols.forEach(protocol => CancelConnect(connectionKey(c.id, protocol)));
  };

  const handleOpenLocalTerminal = async () => {
    updateConnecting("__local", true);

    try {
      const connectResult = parseConnectResult(await StartLocalTerminal());
      const sessionId = connectResult.sessionId;

      await closeOtherSessionsOnPhone(sessionId);
      setTabs((prev) => addTab(prev, {
        id: sessionId,
        title: t("app.localTerminal"),
        type: "local",
        color: "var(--green)",
        homePath: connectResult.homePath,
      }));

      setActiveTab(sessionId);
    } catch (err) {
      setConnectionError({
        title: t("app.localTerminalFailed"),
        message: typeof err === "string" ? err : err?.message || t("app.unableToConnect"),
        connection: t("app.localTerminal"),
      });
    } finally {
      updateConnecting("__local", false);
    }
  };

  const handleConnectVia = async (connection, jumpHost) => {
    updateConnecting(connectionKey(connection.id, "ssh"), true);
    try {
      const connectResult = parseConnectResult(await ConnectSSHVia(connection.id, jumpHost.id));
      const sessionId = connectResult.sessionId;
      await closeOtherSessionsOnPhone(sessionId);
      setTabs((prev) => addTab(prev, {
        id: sessionId,
        type: "ssh",
        connectionId: connection.id,
        title: `${connection.name} via ${jumpHost.name}`,
        color: connection.color,
        homePath: connectResult.homePath,
      }));
      setActiveTab(sessionId);
    } catch (err) {
      const message =
        typeof err === "string" ? err : err?.message || t("app.unableToConnect");

      if (!/cancel/i.test(message)) {
        setConnectionError({
          title: t("app.connectionFailed"),
          message,
          connection: `${connection.name} via ${jumpHost.name}`,
        });
      }
    } finally {
      updateConnecting(connectionKey(connection.id, "ssh"), false);
    }
  };



  const getUploadErrorMessage = (err) =>
    typeof err === "string" ? err : err?.message || String(err);

  const uploadFile = async () => {
    // Si no hay una sesión SSH activa, detenemos la operación
    if (!activeTab || isDesktop(tabs.find(tab => tab.id === activeTab)?.type)) {
      showAlert(t("app.selectActiveSession"));
      return;
    }

    const currentRemotePath = fileTreeRef.current?.currentPath || "/";

    try {
      await UploadFile(activeTab, currentRemotePath);

      fileTreeRef.current?.refresh();
    } catch (err) {
      const message = getUploadErrorMessage(err);

      if (message.includes("cancelad")) {
        console.log("Subida cancelada por el usuario.");
        return;
      }
      console.error("Error al subir archivo:", err);
      showAlert(t("app.uploadError", { error: message }));
    }
  };

  useEffect(() => {
    const unsubscribe = Events.On(
      "remote-files-dropped",
      async (event) => {
        const payload = event.data || {};
        const targetAttrs = payload.details?.Attributes || payload.details?.attributes || {};
        if (targetAttrs["data-remote-file-drop-target"] !== "true") return;
        if (!activeTab || isLocalActive || isDesktopActive) {
          showAlert(t("app.selectActiveSession"));
          return;
        }

        const localPaths = (payload.files || []).filter(Boolean);
        if (localPaths.length === 0) return;

        const currentRemotePath = fileTreeRef.current?.currentPath || "/";
        try {
          for (const localPath of localPaths) {
            await UploadDroppedFile(activeTab, currentRemotePath, localPath);
          }
          fileTreeRef.current?.refresh();
        } catch (err) {
          const message = getUploadErrorMessage(err);
          if (message.includes("transferencia cancelada")) return;
          console.error("Error al subir archivo arrastrado:", err);
          showAlert(t("app.uploadError", { error: message }));
        }
      },
    );

    return () => unsubscribe();
  }, [activeTab, isLocalActive, isDesktopActive, t]);

  const handleAcceptInvite = async (invite) => {
    setAcceptingInviteId(invite.id);
    try {
      await AcceptShare(invite.id, invite.encryptedKey, invite.blobId);
      await reload();
      await refreshPendingInvites();
      setExpandedFolders((prev) =>
        prev.includes("__pending_invites") ? prev : [...prev, "__pending_invites"],
      );
    } catch (err) {
      console.error(err);
      showAlert(typeof err === "string" ? err : err?.message || t("app.acceptInviteError"));
    } finally {
      setAcceptingInviteId(null);
    }
  };

  const handleDeclineInvite = (invite) => {
    setDeclineInviteTarget(invite);
  };

  const confirmDeclineInvite = async () => {
    const invite = declineInviteTarget;
    if (!invite) return;
    setDeclineInviteTarget(null);
    setAcceptingInviteId(invite.id);
    try {
      await CancelShare(invite.id);
      await refreshPendingInvites();
    } catch (err) {
      console.error(err);
      showAlert(typeof err === "string" ? err : err?.message || t("app.declineInviteError"));
    } finally {
      setAcceptingInviteId(null);
    }
  };

  const confirmDeleteConnection = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await DeleteConnection(deleteTarget.id);
      const removedTabs = tabs.filter((tab) => tab.connectionId === deleteTarget.id);
      const closing = removedTabs.map(closeTabResources);
      const remainingTabs = tabs.filter((tab) => tab.connectionId !== deleteTarget.id);
      setTabs((prev) => prev.filter((tab) => tab.connectionId !== deleteTarget.id));
      setActiveTab((current) =>
        removedTabs.some((tab) => tab.id === current) ? remainingTabs[0]?.id ?? null : current,
      );
      await Promise.all(closing);
      await reload();
      setDeleteTarget(null);
    } catch (err) {
      console.error(err);
      setDeleteError(typeof err === "string" ? err : err?.message || t("app.unableDeleteConnection"));
    } finally {
      setDeleteBusy(false);
    }
  };

  const confirmDeleteFolder = async () => {
    if (!deleteFolderTarget) return;
    setDeleteFolderBusy(true);
    setDeleteFolderError("");
    try {
      await DeleteFolder(deleteFolderTarget.id);
      await reload();
      setDeleteFolderTarget(null);
    } catch (err) {
      console.error(err);
      setDeleteFolderError(typeof err === "string" ? err : err?.message || t("app.unableDeleteFolder"));
    } finally {
      setDeleteFolderBusy(false);
    }
  };

  const closeTabResources = async ({ id: tabId, type }) => {
    try {
      if (type === "rdp") await closeRDP(tabId);
      else if (["vnc", "novnc"].includes(type)) await closeVNC(tabId);
      else await CloseSession(tabId);
    } catch (err) {
      console.error("Failed to close session", err);
    }

    closeSessionWindows(tabId);
    const entry = terminalsRef.current.get(tabId);
    if (entry) {
      entry.term.dispose();
      entry.container.remove();
      terminalsRef.current.delete(tabId);
    }
    if (attachedSessionRef.current === tabId) {
      attachedSessionRef.current = null;
      termRef.current = null;
    }

    setFileTreePaths((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
  };

  const handleCloseTab = async (tabId) => {
    const tab = tabs.find((item) => item.id === tabId);
    if (!tab) return;
    const closing = closeTabResources(tab);
    setTabs((prev) => prev.filter((item) => item.id !== tabId));
    setActiveTab((current) =>
      current === tabId ? tabs.find((item) => item.id !== tabId)?.id ?? null : current,
    );
    await closing;
  };

  // Show vault screen before main UI
  if (!vaultUnlocked) {
    return <VaultUnlock onUnlocked={() => setVaultUnlocked(true)} />;
  }

  return (
    <div className={`app-shell${tabs.length > 0 ? " has-tabs" : ""}${phone ? ` mobile-view-${mobileView}` : ""}`}>
      <div className="topbar">
        {phone && tabs.length > 0 && activeTabData && (
          <button
            type="button"
            className="topbar-back-btn"
            aria-label={t("mobile.disconnect")}
            onClick={() => setDisconnectTarget(activeTabData)}
          >
            <FaChevronLeft />
            <span style={{ color: activeTabData.color || undefined }}>{activeTabData.title}</span>
          </button>
        )}
        <div className="topbar-logo">
          <ConduiLogo horizontal className="topbar-logo-image" />
          <span className="topbar-logo-tagline">{t("app.sshManager")}</span>
        </div>
        <InAppWindowTabs sessionNames={Object.fromEntries(tabs.map((tab) => [tab.id, tab.title]))} />
        <div className="topbar-account">
          {updateRelease && (
            <button
              className="topbar-update-badge"
              onClick={() => setAccountModalOpen(true)}
              data-tooltip={
                updateRelease.Version
                  ? t("app.updateAvailableVersion", { version: updateRelease.Version })
                  : t("app.updateAvailable")
              }
            >
              <span className="topbar-update-dot" />
              {t("app.updateAvailable")}
            </button>
          )}
          <button
            className="topbar-account-btn"
            onClick={() => setAccountModalOpen(true)}
            data-tooltip={accountStatus?.loggedIn ? accountStatus.email : t("app.signInToSync")}
          >
            {accountStatus?.loggedIn ? (
              <>
                <span className="topbar-avatar-sm">
                  {accountStatus.email?.[0]?.toUpperCase()}
                </span>
                <span className="topbar-account-email">{accountStatus.email}</span>
                <span className={`tier-badge tier-${accountStatus.tier}`}>
                  {accountStatus.tier === "pro" ? t("common.pro") : t("common.free")}
                </span>
              </>
            ) : (
              <>
                <FaUser style={{ fontSize: 12 }} />
                <span>{t("app.signIn")}</span>
              </>
            )}
          </button>
        </div>
      </div>
      {/* TOP BAR */}
      {/*
      <div className="topbar">
        <span className="topbar-logo">ModernTerm</span>
        <div className="topbar-actions">
          <button className="topbar-btn primary" onClick={openNewConnection}>
            + New Connection
          </button>
          <button className="topbar-btn">Upload</button>
          <button className="topbar-btn">Download</button>
          <button className="topbar-btn">Tunnels</button>
          <button className="topbar-btn">Settings</button>
        </div>
        <div className="topbar-search-wrap">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <input className="topbar-search" placeholder="Search (⌘K)" />
        </div>
        <div className="topbar-right">
          <button className="topbar-icon-btn">Alerts</button>
          <button className="topbar-icon-btn">Layout</button>
          <div className="topbar-avatar">M</div>
        </div>
      </div>
      */}

      {/* MAIN */}
      <div className="main-content">
        <InAppWindowHost />
        <LeftSidebar
          tabs={tabs}
          folders={folders}
          connections={connections}
          pendingInvites={pendingInvites}
          acceptingInviteId={acceptingInviteId}
          expandedFolders={expandedFolders}
          onToggleFolder={(id) =>
            setExpandedFolders((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            )
          }
          onOpenConnection={handleOpenConnection}
          onCancelConnect={handleCancelConnect}
          onNewConnection={openNewConnection}
          onNewFolder={openNewFolder}
          onEditConnection={(c) => {
            setEditingConnection(c);
            setConnectionModalOpen(true);
          }}
          onDeleteConnection={(c) => {
            setDeleteError("");
            setDeleteTarget(c);
          }}
          onAssignFolder={(c) => {
            setAssigningConnection(c);
            setAssignFolderModalOpen(true);
          }}
          onEditFolder={(f) => {
            setEditingFolder(f);
            setFolderModalOpen(true);
          }}
          onDeleteFolder={(f) => {
            setDeleteFolderError("");
            setDeleteFolderTarget(f);
          }}
          connectingIds={connectingIds}
          activeSessionId={activeTab}
          onShareConnection={(c) => setShareTarget(c)}
          onUnlockPendingConnection={() => setUnlockPendingTarget(connections.filter((c) => c.passwordPending))}
          onConnectVia={handleConnectVia}
          onAcceptInvite={handleAcceptInvite}
          onDeclineInvite={handleDeclineInvite}
          accountStatus={accountStatus}
          syncing={pendingSyncs > 0}
        />

        {/* Main card — tarjeta única con solapas arriba */}
        <div className="main-card">
          <TabBar
            tabs={tabs}
            activeTab={activeTab}
            onSelect={setActiveTab}
            onClose={handleCloseTab}
            onReconnect={handleReconnect}
            onOpenLocalTerminal={handleOpenLocalTerminal}
            connectingIds={connectingIds}
          />
          <div
            className="card-inner"
            style={{ display: tabs.length > 0 ? "flex" : "none" }}
          >
            <div className="card-mid">
              {!isLocalActive && !isDesktopActive && (
              <div
                className="files-panel"
                data-file-drop-target
                data-remote-file-drop-target="true"
              >
                <div className="files-drop-hint" aria-hidden="true">
                  <MdUploadFile />
                  <span>{t("app.dropUploadRemote")}</span>
                </div>
                <div className="files-header">
                  {t("app.remoteFiles")}
                  <div className="files-header-actions">
                    <button
                      className="files-header-btn"
                      aria-label={t("app.parentDirectory")}
                      data-tooltip={t("app.parentDirectory")}
                      onClick={() => fileTreeRef.current?.goParent()}
                    >
                      <FaLevelUpAlt />
                    </button>
                    <button
                      className="files-header-btn"
                      aria-label={t("app.uploadHere")}
                      data-tooltip={t("app.uploadHere")}
                      onClick={uploadFile}
                    >
                      <MdUploadFile />
                    </button>
                    <button
                      className="files-header-btn"
                      onClick={() => fileTreeRef.current?.refresh()}
                    >
                      <GrRefresh />
                    </button>
                    <button className="files-header-btn">
                      <BsThreeDots />
                    </button>
                  </div>
                </div>
                <RemoteFileTree
                  sessionId={activeTab}
                  initialPath={fileTreePaths[activeTab] || activeTabData?.homePath || "/"}
                  onPathChange={rememberFileTreePath}
                  dbManagerEnabled={features.dbManager}
                  ref={fileTreeRef}
                />
              </div>
              )}
              <div className="terminal-card">
                <div className="terminal-titlebar">
                  <span
                    className={
                      "terminal-titlebar-dot" +
                      (activeTabData?.disconnected ? " disconnected" : "")
                    }
                  />
                  <span className="terminal-title">
                    {activeTabData ? activeTabData.title : t("app.noSession")}
                  </span>
                  {activeTabData?.disconnected && (
                    <span className="terminal-titlebar-status">
                      {t("app.disconnected")}
                    </span>
                  )}
                  <div className="terminal-titlebar-actions" />
                </div>
                <div className="terminal-container">
                  <div
                    ref={terminalRef}
                    style={{ visibility: isDesktopActive ? "hidden" : undefined }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setTerminalContextMenu({ x: event.clientX, y: event.clientY });
                    }}
                  />
                  {tabs.filter(tab => ["vnc", "novnc"].includes(tab.type)).map(tab => (
                    <VNCView key={tab.id} session={tab} active={tab.id === activeTab} setTabs={setTabs} />
                  ))}
                  {tabs.filter(tab => tab.type === "rdp").map(tab => (
                    <RDPView key={tab.id} session={tab} active={tab.id === activeTab} setTabs={setTabs} />
                  ))}
                  {terminalContextMenu && !isDesktopActive && (
                    <ContextMenu
                      x={terminalContextMenu.x}
                      y={terminalContextMenu.y}
                      items={[
                        {
                          label: t("app.copy"),
                          icon: <FaCopy />,
                          onClick: copyTerminalSelection,
                        },
                        {
                          label: t("app.paste"),
                          icon: <FaPaste />,
                          onClick: pasteIntoTerminal,
                        },
                        { divider: true },
                        {
                          label: t("app.clearConsole"),
                          icon: <FaEraser />,
                          onClick: clearTerminal,
                        },
                      ]}
                      onClose={() => setTerminalContextMenu(null)}
                    />
                  )}
                  {activeTabData?.disconnected && (
                    <div className="terminal-disconnect-overlay">
                      <div className="terminal-disconnect-icon">
                        <FaExclamationTriangle />
                      </div>
                      <div className="terminal-disconnect-message">
                        {t("app.sessionDisconnected")}
                      </div>
                      {!isLocalActive && (
                        <div className="terminal-reconnect-spacer">
                          <button
                            className="terminal-reconnect-btn"
                            disabled={!!connectingIds[connectionKey(activeTabData?.connectionId, activeTabData?.type || "ssh")]}
                            onClick={() => handleReconnect(activeTabData)}
                          >
                            <FaRedoAlt />
                             &nbsp;
                            {!!connectingIds[connectionKey(activeTabData?.connectionId, activeTabData?.type || "ssh")]
                              ? t("app.connecting")
                              : t("app.reconnect")}
                             
                          </button>
                          <button
                            className="terminal-close-btn"
                            aria-label={t("common.close")}
                            data-tooltip={t("common.close")}
                            onClick={() => handleCloseTab(activeTabData.id)}
                          >
                            <FaTimes />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {remoteSessionId && <ResourceBar stats={systemStats} />}
              </div>
            </div>
            {!isLocalActive && !isDesktopActive && (
              <BottomPanel
                dockerAvailable={dockerAvailable}
                virtualBoxAvailable={virtualBoxAvailable}
                sessionId={activeTab}
                connectionId={activeTabData?.connectionId}
                remoteHost={connections.find((c) => c.id === activeTabData?.connectionId)?.host}
                accountStatus={accountStatus}
                features={features}
                onUpgrade={() => setAccountModalOpen(true)}
                mobileTab={phone ? mobileView : undefined}
              />
            )}
            {phone && mobileView === "resources" && (
              <MobileResources stats={systemStats} />
            )}
          </div>

          {tabs.length === 0 && (
            <div
              className="card-inner"
              style={{ alignItems: "center", justifyContent: "center" }}
            >
              <div style={{ textAlign: "center", color: "var(--text-muted)" }}>
                <div style={{ fontSize: "32px", marginBottom: "12px" }}> <TiFlashOutline /></div>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 600,
                    marginBottom: "6px",
                    color: "var(--text-secondary)",
                  }}
                >
                  {t("app.noActiveSessions")}
                </div>
                <div style={{ fontSize: "12px" }}>
                  {t("app.doubleClickToStart")}
                </div>
                <button
                  className="terminal-reconnect-btn"
                  style={{ marginTop: "16px" }}
                  onClick={handleOpenLocalTerminal}
                  disabled={!!connectingIds["__local"]}
                >
                  <FaTerminal /> &nbsp;
                  {!!connectingIds["__local"]
                    ? t("app.connecting")
                    : t("app.openLocalTerminal")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {phone && tabs.length > 0 && (
        <MobileNav
          view={mobileView}
          onChange={(view) => { activateInAppWindow(null); setMobileView(view); }}
          isPro={accountStatus?.tier === "pro"}
          onUpgrade={() => setAccountModalOpen(true)}
          hideFiles={isLocalActive}
          dockerAvailable={dockerAvailable}
          virtualBoxAvailable={virtualBoxAvailable}
        />
      )}

      {/* MODALS */}
      <Modal
        open={folderModalOpen}
        onClose={() => {
          if (formBusy) return;
          setFolderModalOpen(false);
          setEditingFolder(null);
        }}
      >
        <FolderModal
          onBusyChange={setFormBusy}
          initialName={editingFolder?.name || ""}
          onSave={async (name) => {
            if (editingFolder) {
              await UpdateFolder(editingFolder.id, name);
            } else {
              await CreateFolder(name);
            }
            await reload();
            setFolderModalOpen(false);
            setEditingFolder(null);
          }}
        />
      </Modal>

      <Modal
        className="connection-dialog"
        open={connectionModalOpen}
        onClose={() => {
          if (formBusy) return;
          setConnectionModalOpen(false);
          setEditingConnection(null);
        }}
      >
        <ConnectionModal
          onBusyChange={setFormBusy}
          folders={folders}
          connections={connections}
          accountStatus={accountStatus}
          initialValue={editingConnection}
          onCancel={() => {
            setConnectionModalOpen(false);
            setEditingConnection(null);
          }}
          onSave={async (connection) => {
            if (editingConnection) {
              await UpdateConnection({
                ...connection,
                id: editingConnection.id,
              });
            } else {
              await CreateConnection(connection);
            }
            await reload();
            setConnectionModalOpen(false);
            setEditingConnection(null);
          }}
        />
      </Modal>

      <Modal
        open={assignFolderModalOpen}
        onClose={() => {
          if (formBusy) return;
          setAssignFolderModalOpen(false);
          setAssigningConnection(null);
        }}
      >
        <AssignFolderModal
          onBusyChange={setFormBusy}
          connection={assigningConnection}
          folders={folders}
          onSave={async (updated) => {
            await UpdateConnection(updated);
            await reload();
            setAssignFolderModalOpen(false);
            setAssigningConnection(null);
          }}
        />
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => {
          if (!deleteBusy) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
      >
        <div>
          <div className="modal-header">
            <h2>{t("app.deleteConnection")}</h2>
            <p>{deleteTarget?.name}</p>
          </div>
          <div className="modal-body">
            <div className="ssh-error-box" style={{ borderColor: "var(--red)" }}>
              <div className="ssh-error-title" style={{ color: "var(--red)" }}>
                {t("app.cannotUndo")}
              </div>
              <p style={{ marginTop: 8, fontSize: 12, color: "var(--text-muted)" }}>
                {t("app.deleteConnectionDescription")}
              </p>
            </div>
            {deleteError && <div className="vault-error">{deleteError}</div>}
          </div>
          <div className="modal-footer">
            <button
              className="btn-secondary"
              disabled={deleteBusy}
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError("");
              }}
            >
              {t("common.cancel")}
            </button>
            <button
              className="btn-primary"
              disabled={deleteBusy}
              onClick={confirmDeleteConnection}
            >
              {deleteBusy ? t("app.deleting") : t("common.delete")}
            </button>
          </div>
        </div>
      </Modal>
      <Modal
        open={!!deleteFolderTarget}
        onClose={() => {
          if (!deleteFolderBusy) {
            setDeleteFolderTarget(null);
            setDeleteFolderError("");
          }
        }}
      >
        <div>
          <div className="modal-header">
            <h2>{t("connection.deleteFolder")}</h2>
            <p>{deleteFolderTarget?.name}</p>
          </div>
          <div className="modal-body">
            <div className="ssh-error-box" style={{ borderColor: "var(--red)" }}>
              <div className="ssh-error-title" style={{ color: "var(--red)" }}>
                {t("app.cannotUndo")}
              </div>
            </div>
            {deleteFolderError && <div className="vault-error">{deleteFolderError}</div>}
          </div>
          <div className="modal-footer">
            <button
              className="btn-secondary"
              disabled={deleteFolderBusy}
              onClick={() => {
                setDeleteFolderTarget(null);
                setDeleteFolderError("");
              }}
            >
              {t("common.cancel")}
            </button>
            <button
              className="btn-primary"
              disabled={deleteFolderBusy}
              onClick={confirmDeleteFolder}
            >
              {deleteFolderBusy ? t("app.deleting") : t("common.delete")}
            </button>
          </div>
        </div>
      </Modal>
      <Modal open={!!declineInviteTarget} onClose={() => setDeclineInviteTarget(null)}>
        <div>
          <div className="modal-header">
            <h2>{t("app.declineInvitation")}</h2>
          </div>
          <div className="modal-body">
            <p>{t("app.declineInvitationConfirm")}</p>
          </div>
          <div className="modal-footer">
            <button className="btn-secondary" onClick={() => setDeclineInviteTarget(null)}>
              {t("common.cancel")}
            </button>
            <button className="btn-primary" onClick={confirmDeclineInvite}>
              {t("common.confirm")}
            </button>
          </div>
        </div>
      </Modal>
      <Modal open={!!connectionError} onClose={() => setConnectionError(null)}>
        <div>
          <div className="modal-header">
            <h2>{connectionError?.title || t("app.connectionFailed")}</h2>

            <p>{t(isDesktop(connectionError?.protocol) ? `connection.${connectionError.protocol}.error` : "app.unableEstablishSsh")}</p>
          </div>

          <div className="modal-body">
            <ResponseMessage {...responseError(connectionError?.message, t(isDesktop(connectionError?.protocol) ? `connection.${connectionError.protocol}.error` : "app.unableEstablishSsh"))} />
          </div>

          <div className="modal-footer">
            <button className="btn-primary" onClick={() => setConnectionError(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
      <AlertModal
        open={!!alertModal}
        title={alertModal?.title}
        message={alertModal?.message}
        onClose={() => setAlertModal(null)}
      />
      {/* Account modal */}
      <Modal className="settings-modal-shell" open={accountModalOpen} onClose={() => { if (!accountBusy) { setAccountModalOpen(false); refreshAccountStatus(); } }}>
        <AccountModal onSync={syncDevices} onBusyChange={setAccountBusy} onClose={() => { if (!accountBusy) { setAccountModalOpen(false); refreshAccountStatus(); } }} />
      </Modal>

      {/* Share modal */}
      <Modal open={!!shareTarget} onClose={() => setShareTarget(null)}>
        {shareTarget && (
          <ShareModal connection={shareTarget} onClose={() => setShareTarget(null)} />
        )}
      </Modal>

      {/* Unlock connections synced from a different vault. All connections currently
          pending are offered together so their shared origin password is asked once. */}
      <Modal open={!!unlockPendingTarget?.length} onClose={() => setUnlockPendingTarget(null)}>
        {!!unlockPendingTarget?.length && (
          <UnlockPendingConnectionModal
            connections={unlockPendingTarget}
            onClose={() => setUnlockPendingTarget(null)}
            onUnlocked={reload}
          />
        )}
      </Modal>

      {/* Host key verification modal */}
      <Modal open={!!hostKeyPrompt} onClose={() => {
        if (hostKeyPrompt) ApproveHostKey(hostKeyPrompt.channelKey, false);
        setHostKeyPrompt(null);
      }}>
        {hostKeyPrompt && (
          <div>
            <div className="modal-header">
              <h2>{t("app.unknownHostKey")}</h2>
              <p>{t("app.firstConnectionTo", { host: hostKeyPrompt.hostname, port: hostKeyPrompt.port })}</p>
            </div>
            <div className="modal-body">
              <div className="ssh-error-box" style={{ borderColor: "var(--yellow)" }}>
                <div className="ssh-error-title" style={{ color: "var(--yellow)" }}>
                  {t("app.verifyFingerprint")}
                </div>
                <div style={{ fontFamily: "monospace", fontSize: 12, marginTop: 8, wordBreak: "break-all" }}>
                  {hostKeyPrompt.fingerprint}
                </div>
                <p style={{ marginTop: 12, fontSize: 12, color: "var(--text-muted)" }}>
                  {t("app.trustHostHelp")}
                </p>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => {
                ApproveHostKey(hostKeyPrompt.channelKey, false);
                setHostKeyPrompt(null);
              }}>{t("common.cancel")}</button>
              <button className="btn-primary" onClick={() => {
                ApproveHostKey(hostKeyPrompt.channelKey, true);
                setHostKeyPrompt(null);
              }}>{t("app.trustAndConnect")}</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!connectionChoice}
        onClose={() => setConnectionChoice(null)}
      >
        <div>
          <div className="modal-header">
            <h2>{t("app.connectionAlreadyActive")}</h2>

            <p>{t("app.chooseHowContinue")}</p>
          </div>

          <div className="modal-body">
            <div className="connection-choice-card">
              <strong>{connectionChoice?.connection?.name}</strong>

              <span>{t("app.serverAlreadyActive")}</span>
            </div>
          </div>

          <div className="modal-footer">
            <button
              className="btn-secondary"
              onClick={() => {
                setActiveTab(connectionChoice.session.id);

                setConnectionChoice(null);
              }}
            >
              {t("app.goToSession")}
            </button>

            <button
              className="btn-primary"
              onClick={() => {
                const c = connectionChoice.connection;

                setConnectionChoice(null);

                handleOpenConnection(c, true, connectionChoice.protocol);
              }}
            >
              {t("app.openNew")}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={!!disconnectTarget} onClose={() => setDisconnectTarget(null)}>
        <div>
          <div className="modal-header">
            <h2>{t("mobile.disconnectTitle", { name: disconnectTarget?.title })}</h2>
            <p>{t("mobile.disconnectBody")}</p>
          </div>
          <div className="modal-footer">
            <button className="btn-secondary" onClick={() => setDisconnectTarget(null)}>
              {t("common.cancel")}
            </button>
            <button
              className="btn-primary"
              onClick={async () => {
                const tab = disconnectTarget;
                setDisconnectTarget(null);
                if (tab) await handleCloseTab(tab.id);
              }}
            >
              {t("mobile.disconnect")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default App;
