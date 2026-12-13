import TransferList from "./TransferList";
import "./PanelList.css";
import { useState, useEffect, useMemo, useRef } from "react";
import { Browser, Events, Call } from "@wailsio/runtime";
import {
  ToggleTunnel,
  AddTunnel,
  DeleteTunnel,
  EditTunnel,
  GetDockerContainers,
  ToggleContainer,
  GetListeningPorts,
  GetDatabases,
  OpenDockerLogWindow,
  OpenDbExplorerWindow,
  GetVirtualBoxVMs,
  VirtualBoxAction,
  GetDockerStats,
  SetSudoPassword,
} from "../../bindings/ssh-gui/app";
import { FaChevronDown, FaChevronUp, FaCompress, FaExpand, FaArrowDown, FaArrowRight, FaArrowUp, FaLock, FaTrash, FaDocker, FaEdit, FaPlay, FaStop, FaDatabase, FaSearch, FaPlus, FaRedoAlt, FaDesktop, FaSave, FaPause } from "react-icons/fa";
import {
  SiPostgresql,
  SiTimescale,
  SiMysql,
  SiMariadb,
  SiMongodb,
  SiRedis,
  SiElastic,
  SiInfluxdb,
  SiNeo4J,
  SiCockroachlabs,
  SiApachecouchdb,
  SiApachecassandra,
  SiScylladb,
  SiOpensearch,
} from "react-icons/si";
import { LuLogs, LuNetwork } from "react-icons/lu";
import { BiTransfer } from "react-icons/bi";
import { GiWarpPipe } from "react-icons/gi";
import { PiCpuFill, PiMemoryFill, PiDiscBold } from "react-icons/pi";
import { GrRefresh, GrFormRefresh } from "react-icons/gr";
import { TbNetwork, TbBackground } from "react-icons/tb";
import { TiFlashOutline } from "react-icons/ti";
import { useTranslation } from "react-i18next";
import ResponseMessage from "./common/ResponseMessage";
import useResponseAction from "../hooks/useResponseAction";
import { isPhone, useIsPhone } from "../platform";
import { usesInAppWindows, openInAppWindow } from "../inAppWindow";
import AlertModal from "./common/AlertModal";
import SudoPasswordModal from "./common/SudoPasswordModal";
import Modal from "./common/Modal";
import TunnelModal from "./TunnelModal";
import useTunnels from "../hooks/useTunnels";
import { MdOutlineFlashAuto, MdOutlineRestartAlt } from "react-icons/md";

const DB_TYPES = {
  PostgreSQL: {
    color: "#3b82f6",
    icon: SiPostgresql,
  },

  TimescaleDB: {
    color: "#b6c41d",
    icon: SiTimescale,
  },

  MySQL: {
    color: "#f97316",
    icon: SiMysql,
  },

  "MySQL / MariaDB": {
    color: "#f97316",
    icon: SiMysql,
  },

  MariaDB: {
    color: "#c084fc",
    icon: SiMariadb,
  },

  MongoDB: {
    color: "#4ade80",
    icon: SiMongodb,
  },

  Redis: {
    color: "#ef4444",
    icon: SiRedis,
  },

  Elasticsearch: {
    color: "#fbbf24",
    icon: SiElastic,
  },

  OpenSearch: {
    color: "#fbbf24",
    icon: SiOpensearch,
  },

  Cassandra: {
    color: "#a855f7",
    icon: SiApachecassandra,
  },

  ScyllaDB: {
    color: "#a855f7",
    icon: SiScylladb,
  },

  CouchDB: {
    color: "#fb923c",
    icon: SiApachecouchdb,
  },

  InfluxDB: {
    color: "#22d3ee",
    icon: SiInfluxdb,
  },

  "SQL Server": {
    color: "#64748b",
    icon: FaDatabase,
  },

  Oracle: {
    color: "#f43f5e",
    icon: FaDatabase,
  },

  Neo4j: {
    color: "#4ade80",
    icon: SiNeo4J,
  },

  ClickHouse: {
    color: "#facc15",
    icon: FaDatabase,
  },

  CockroachDB: {
    color: "#3b82f6",
    icon: SiCockroachlabs,
  },

  RethinkDB: {
    color: "#f97316",
    icon: FaDatabase,
  },

  ArangoDB: {
    color: "#a855f7",
    icon: FaDatabase,
  },
};

const TABS = [
  { id: "transfers", labelKey: "panel.transfers", icon: <BiTransfer /> },
  { id: "tunnels", labelKey: "panel.tunnels", icon: <GiWarpPipe /> },
  { id: "ports", labelKey: "panel.ports", icon: <LuNetwork /> },
  { id: "docker", labelKey: "panel.docker", icon: <FaDocker /> },
  { id: "virtualbox", labelKey: "panel.virtualbox", icon: <FaDesktop /> },
  { id: "databases", labelKey: "panel.databases", icon: <FaDatabase />, pro: true },
];

const DOCKER_STATE_SORT_ORDER = [
  "running",
  "paused",
  "restarting",
  "created",
  "removing",
  "exited",
  "dead",
];

const DOCKER_STATUS_TIME_UNITS = {
  second: 1,
  minute: 60,
  hour: 60 * 60,
  day: 60 * 60 * 24,
  week: 60 * 60 * 24 * 7,
  month: 60 * 60 * 24 * 30,
  year: 60 * 60 * 24 * 365,
};

function StatPill({ label, value, sub, warn = false, icon = null }) {
  const color = warn ? "var(--red)" : "var(--accent)";
  const bg = warn ? "rgba(239,68,68,0.1)" : "rgba(99,102,241,0.08)";
  return (
    <span style={{
      display: "inline-flex", alignItems: "baseline", gap: 4,
      padding: "1px 7px", borderRadius: 4,
      background: bg, fontSize: 10.5,
    }}>
      {icon && <span>{icon}</span>}
      <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>{label}</span>
      <span style={{ color, fontWeight: 700 }}>{value}</span>
      {sub && <span style={{ color: "var(--text-muted)", fontSize: 9.5 }}>({sub})</span>}
    </span>
  );
}

function Spec({ icon, label, mono = false, muted = false }) {
  return (
    <span style={{
      display: "flex", alignItems: "center", gap: 4,
      fontSize: 11,
      color: muted ? "var(--text-muted)" : "var(--text-secondary)",
      fontFamily: mono ? "monospace" : undefined,
    }}>
      <span style={{ fontSize: 10 }}>{icon}</span>
      {label}
    </span>
  );
}

function ActionBtn({ children, title, color, onClick, disabled, style = {} }) {
  return (
    <button
      aria-label={title}
      data-tooltip={title}
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: "5px 7px", cursor: disabled ? "default" : "pointer",
        background: color, color: "#fff", border: "none",
        borderRadius: 4, fontSize: 11, display: "flex",
        alignItems: "center", justifyContent: "center",
        opacity: disabled ? 0.5 : 1,
        transition: "opacity .15s",
        ...style,
      }}
      onMouseEnter={e => !disabled && (e.currentTarget.style.opacity = "0.82")}
      onMouseLeave={e => !disabled && (e.currentTarget.style.opacity = "1")}
    >
      {children}
    </button>
  );
}

function dockerPortURL(mapping, remoteHost) {
  const binding = mapping.match(/^(.*):(\d+)(?:-\d+)?->\d+(?:-\d+)?\/tcp$/);
  if (!binding) return null;

  const [, address, port] = binding;
  const host = address.replace(/^\[|\]$/g, "");
  const sshHost = remoteHost?.trim().replace(/^\[|\]$/g, "");
  const wildcard = !host || host === "0.0.0.0" || host === "::";
  const loopback = /^(127\.|::1$)/.test(host);
  if (loopback && host !== sshHost) return null;

  const destination = wildcard ? sshHost : host;
  if (!destination || !/^[a-z0-9.:%_-]+$/i.test(destination)) return null;
  const authority = destination.includes(":") ? "[" + destination + "]" : destination;
  try {
    return new URL("http://" + authority + ":" + port).href;
  } catch {
    return null;
  }
}

function openDockerPort(event) {
  event.preventDefault();
  Browser.OpenURL(event.currentTarget.href).catch(console.error);
}

export default function BottomPanel({ sessionId, connectionId, remoteHost, accountStatus, features, onUpgrade, mobileTab, dockerAvailable, virtualBoxAvailable }) {
  const { t } = useTranslation();
  const isPro = accountStatus?.tier === "pro";
  const dbManagerEnabled = !!features?.dbManager;
  const [selectedTab, setActiveTab] = useState("transfers");
  const visibleTabs = TABS.filter(({ id }) =>
    (id !== "docker" || dockerAvailable) && (id !== "virtualbox" || virtualBoxAvailable),
  );
  const activeTab = visibleTabs.some(({ id }) => id === selectedTab) ? selectedTab : "transfers";
  // collapsed (default): only the tab strip | docked: fixed below the console |
  // fullscreen: covers the console area.
  const [panelMode, setPanelMode] = useState("collapsed");
  // On phones the bottom nav drives this: a panel tab id opens it fullscreen,
  // anything else (console, resources, files...) keeps it hidden.
  const phone = useIsPhone();
  const phoneShowsPanel = phone && visibleTabs.some((tb) => tb.id === mobileTab);
  const mode = phone ? (phoneShowsPanel ? "fullscreen" : "collapsed") : panelMode;
  const collapsed = mode === "collapsed";
  const fullscreen = mode === "fullscreen";
  useEffect(() => {
    if (phoneShowsPanel) setActiveTab(mobileTab);
  }, [phoneShowsPanel, mobileTab]);

  // Estados de datos
  const [logs, setLogs] = useState([]);
  const [transfers, setTransfers] = useState({});
  const { tunnels, reload: fetchTunnels, error: tunnelLoadError } = useTunnels(connectionId);
  const [containers, setContainers] = useState([]);
  const [ports, setPorts] = useState([]);
  const [panelSearch, setPanelSearch] = useState("");
  const [portSort, setPortSort] = useState({ key: "port", direction: "asc" });
  const [dockerSort, setDockerSort] = useState({ key: "state", direction: "asc" });
  const [vboxSort, setVboxSort] = useState({ key: "state", direction: "asc" });
  const [databaseSort, setDatabaseSort] = useState({ key: "name", direction: "asc" });
  const [databases, setDatabases] = useState([]);
  const [vms, setVms] = useState([]);
  const [vboxError, setVboxError] = useState(null);
  const [vboxActionLoading, setVboxActionLoading] = useState(null);
  const [dockerStats, setDockerStats] = useState({}); // map containerID to stats
  const dockerOpen = useResponseAction();
  const dockerControl = useResponseAction();
  const [containerAction, setContainerAction] = useState(null);
  const dockerSession = useRef(sessionId);
  dockerSession.current = sessionId;
  const pendingContainerAction = containerAction?.sessionId === sessionId ? containerAction : null;

  useEffect(() => {
    setContainerAction(null);
  }, [sessionId]);
  const [alertModal, setAlertModal] = useState(null);
  const showAlert = (message, title = t("app.notice")) =>
    setAlertModal({ title, message });

  // Estado para modal de contraseña sudo
  const [sudoPasswordSessionId, setSudoPasswordSessionId] = useState(null);
  const [deleteTunnelTarget, setDeleteTunnelTarget] = useState(null);
  const [forceStopTarget, setForceStopTarget] = useState(null);


  // Estados para la Modal del Túnel (Crea y Edita)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTunnelId, setEditingTunnelId] = useState(null);
  const [formLocalPort, setFormLocalPort] = useState("");
  const [formRemoteHost, setFormRemoteHost] = useState("127.0.0.1");
  const [formRemotePort, setFormRemotePort] = useState("");

  // 1. ESCUCHAR EVENTOS GLOBALES DE WAILS (Corregido con referencias limpias)
  useEffect(() => {
    // Usamos actualizaciones funcionales (prev) => ... para que React no necesite
    // meter el estado en las dependencias del useEffect y no se pierdan los eventos
    const offLog = Events.On("log-event", (event) => {
      const log = event.data;
      setLogs((prev) => {
        // Evitar duplicados rápidos en renderizado y limitar a 200 líneas
        return [log, ...prev].slice(0, 200);
      });
    });

    const offTransfer = Events.On("transfer-status", (event) => {
      const data = event.data;
      setTransfers((prev) => ({
        ...prev,
        [data.id]: {
          ...data,
          startedAt: prev[data.id]?.startedAt ?? Date.now() - (data.elapsedSeconds || 0) * 1000,
        },
      }));
    });

    return () => {
      if (offLog) offLog();
      if (offTransfer) offTransfer();
    };
  }, []); // Se mantiene ejecutado una sola vez al montar el componente global

  // 2. Cargar datos dinámicos bajo demanda y Auto-refresh de Docker
  useEffect(() => {
    if (!sessionId || collapsed) return;

    // Limpiar datos al cambiar de sesión activa
    setContainers([]);
    setPorts([]);
    setDatabases([]);
    setVms([]);
    setDockerStats({});
    setVboxError(null);

    if (activeTab === "tunnels") {
      fetchTunnels();
    }

    if (activeTab === "docker") {
      fetchContainers();
      fetchStats();
      const intContainers = setInterval(fetchContainers, 4000);
      const intStats = setInterval(fetchStats, 3000);
      return () => { clearInterval(intContainers); clearInterval(intStats); };
    }

    if (activeTab === "ports") {
      fetchPorts();
      const intervalId = setInterval(fetchPorts, 5000);
      return () => clearInterval(intervalId);
    }

    if (activeTab === "databases") {
      fetchDatabases();
      const intervalId = setInterval(fetchDatabases, 10000);
      return () => clearInterval(intervalId);
    }

    if (activeTab === "virtualbox") {
      fetchVMs();
      const intervalId = setInterval(fetchVMs, 8000);
      return () => clearInterval(intervalId);
    }
  }, [activeTab, sessionId, connectionId, collapsed]);

  // --- Operaciones de Tunnels ---
  // Persisted per connection (survive reconnects/restarts and sync across
  // devices); only ToggleTunnel needs sessionId, since starting a listener
  // requires a live SSH client.
  const openCreateModal = () => {
    setEditingTunnelId(null);
    setFormLocalPort("");
    setFormRemoteHost("127.0.0.1");
    setFormRemotePort("");
    setIsModalOpen(true);
  };

  const openEditModal = (t) => {
    setEditingTunnelId(t.id);
    setFormLocalPort(t.localPort);
    setFormRemoteHost(t.remoteHost);
    setFormRemotePort(t.remotePort);
    setIsModalOpen(true);
  };

  const handleSaveTunnel = async (e) => {
    e.preventDefault();
    if (!connectionId || !formLocalPort || !formRemoteHost || !formRemotePort)
      return;

    try {
      if (editingTunnelId) {
        await EditTunnel(
          editingTunnelId,
          parseInt(formLocalPort, 10),
          formRemoteHost,
          parseInt(formRemotePort, 10),
        );
      } else {
        await AddTunnel(
          connectionId,
          parseInt(formLocalPort, 10),
          formRemoteHost,
          parseInt(formRemotePort, 10),
        );
      }
      setIsModalOpen(false);
      await fetchTunnels();
    } catch (err) {
      showAlert(t("panel.tunnelError", { error: err }));
    }
  };

  const handleToggleTunnel = async (tunnel) => {
    try {
      await ToggleTunnel(
        sessionId,
        tunnel.id,
        tunnel.localPort,
        tunnel.remoteHost,
        tunnel.remotePort,
        !tunnel.active,
      );
      await fetchTunnels();
    } catch (err) {
      console.error("Error al conmutar túnel:", err);
    }
  };

  const handleDeleteTunnel = (tunnelId) => {
    setDeleteTunnelTarget(tunnelId);
  };

  const confirmDeleteTunnel = async () => {
    const tunnelId = deleteTunnelTarget;
    if (!tunnelId) return;
    setDeleteTunnelTarget(null);
    try {
      await DeleteTunnel(tunnelId);
      await fetchTunnels();
    } catch (err) {
      console.error("Error al eliminar túnel:", err);
    }
  };

  // --- Puertos ---
  const fetchPorts = async () => {
    try {
      const res = await GetListeningPorts(sessionId);
      setPorts(res || []);
    } catch (err) {
      console.error("Error al obtener puertos:", err);
    }
  };

  const handlePortSort = (key) => {
    setPortSort((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const handleDockerSort = (key) => {
    setDockerSort((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const handleVboxSort = (key) => {
    setVboxSort((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const handleDatabaseSort = (key) => {
    setDatabaseSort((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const compareText = (left, right) =>
    String(left ?? "").localeCompare(String(right ?? ""), undefined, {
      numeric: true,
      sensitivity: "base",
    });

  const compareDockerState = (left, right) => {
    const leftIndex = DOCKER_STATE_SORT_ORDER.indexOf(String(left ?? "").toLowerCase());
    const rightIndex = DOCKER_STATE_SORT_ORDER.indexOf(String(right ?? "").toLowerCase());
    const normalizedLeft = leftIndex === -1 ? DOCKER_STATE_SORT_ORDER.length : leftIndex;
    const normalizedRight = rightIndex === -1 ? DOCKER_STATE_SORT_ORDER.length : rightIndex;
    return normalizedLeft - normalizedRight || compareText(left, right);
  };

  const parseDockerStatusTime = (status) => {
    const normalized = String(status ?? "").toLowerCase();
    if (!normalized) return null;
    if (normalized.includes("less than a second")) return 0;

    const wordAmountMatch = normalized.match(/\b(a|an)\s+(second|minute|hour|day|week|month|year)s?\b/);
    if (wordAmountMatch) {
      return DOCKER_STATUS_TIME_UNITS[wordAmountMatch[2]];
    }

    const amountMatch = normalized.match(/\b(\d+)\s+(second|minute|hour|day|week|month|year)s?\b/);
    if (!amountMatch) return null;

    return Number(amountMatch[1]) * DOCKER_STATUS_TIME_UNITS[amountMatch[2]];
  };

  const compareDockerStatus = (left, right) => {
    const leftSeconds = parseDockerStatusTime(left);
    const rightSeconds = parseDockerStatusTime(right);

    if (leftSeconds !== null && rightSeconds !== null && leftSeconds !== rightSeconds) {
      return leftSeconds - rightSeconds;
    }

    if (leftSeconds !== null && rightSeconds === null) return -1;
    if (leftSeconds === null && rightSeconds !== null) return 1;

    return compareText(left, right);
  };

  const matchesSearch = (values) => {
    const query = panelSearch.trim().toLowerCase();
    if (!query) return true;
    return values.some((value) => String(value ?? "").toLowerCase().includes(query));
  };

  const searchPlaceholder = {
    docker: t("panel.searchContainers"),
    ports: t("panel.searchPorts"),
    virtualbox: t("panel.searchVms"),
    databases: t("panel.searchDatabases"),
  }[activeTab];

  const showPanelSearch =
    activeTab === "docker" ||
    activeTab === "ports" ||
    activeTab === "virtualbox" ||
    (activeTab === "databases" && isPro);

  const visiblePorts = useMemo(() => {
    const filtered = ports.filter((p) =>
      matchesSearch([p.proto, p.port, p.address, p.process]),
    );

    return [...filtered].sort((a, b) => {
      const direction = portSort.direction === "asc" ? 1 : -1;
      if (portSort.key === "port") {
        return ((Number(a.port) || 0) - (Number(b.port) || 0)) * direction;
      }

      const left = String(a[portSort.key] ?? "").toLowerCase();
      const right = String(b[portSort.key] ?? "").toLowerCase();
      return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" }) * direction;
    });
  }, [ports, panelSearch, portSort]);

  const sortedContainers = useMemo(() => (
    containers.filter((c) =>
      matchesSearch([c.names, c.image, c.stack, c.state, c.status, c.ports]),
    ).sort((a, b) => {
      const direction = dockerSort.direction === "asc" ? 1 : -1;
      if (dockerSort.key === "state") {
        return (compareDockerState(a.state, b.state) || compareDockerStatus(a.status, b.status) || compareText(a.names, b.names)) * direction;
      }
      if (dockerSort.key === "stack" || dockerSort.key === "ports") {
        return (compareText(a[dockerSort.key], b[dockerSort.key]) || compareText(a.names, b.names)) * direction;
      }
      return (compareText(a.names, b.names) || compareDockerState(a.state, b.state)) * direction;
    })
  ), [containers, panelSearch, dockerSort]);

  const sortedVms = useMemo(() => (
    vms.filter((vm) =>
      matchesSearch([vm.name, vm.uuid, vm.state, vm.memoryMb, vm.cpus, vm.os, vm.ip, vm.autostart]),
    ).sort((a, b) => {
      const direction = vboxSort.direction === "asc" ? 1 : -1;
      if (vboxSort.key === "state") {
        return (compareText(a.state, b.state) || compareText(a.name, b.name)) * direction;
      }
      return (compareText(a.name, b.name) || compareText(a.state, b.state)) * direction;
    })
  ), [vms, panelSearch, vboxSort]);

  const sortedDatabases = useMemo(() => (
    databases.filter((db) =>
      matchesSearch([db.name, db.port, db.address, db.source, db.container, db.image]),
    ).sort((a, b) => {
      const direction = databaseSort.direction === "asc" ? 1 : -1;
      if (databaseSort.key === "port") {
        return (((Number(a.port) || 0) - (Number(b.port) || 0)) || compareText(a.name, b.name)) * direction;
      }
      return (compareText(a.name, b.name) || ((Number(a.port) || 0) - (Number(b.port) || 0))) * direction;
    })
  ), [databases, panelSearch, databaseSort]);

  const sortIcon = (sort, key) => {
    if (sort.key !== key) return null;
    return sort.direction === "asc" ? <FaArrowUp /> : <FaArrowDown />;
  };

  // --- Bases de datos ---
  const fetchDatabases = async () => {
    try {
      const res = await GetDatabases(sessionId);
      setDatabases(res || []);
    } catch (err) {
      console.error("Error al obtener bases de datos:", err);
    }
  };

  // --- VirtualBox ---
  const fetchVMs = async () => {
    try {
      const res = await GetVirtualBoxVMs(sessionId);
      setVms(res || []);
      setVboxError(null);
    } catch (err) {
      setVboxError(typeof err === "string" ? err : err?.message || t("panel.virtualboxUnavailableFallback"));
      setVms([]);
    }
  };

  const handleVMAction = async (vmName, action) => {
    setVboxActionLoading(vmName + ":" + action);
    try {
      await VirtualBoxAction(sessionId, vmName, action);
      await fetchVMs();
    } catch (err) {
      console.error("VBox action error:", err);
    } finally {
      setVboxActionLoading(null);
    }
  };

  // --- Operaciones de Docker ---
  const fetchContainers = async () => {
    try {
      const res = await GetDockerContainers(sessionId);
      if (dockerSession.current === sessionId) setContainers(res || []);
    } catch (err) {
      console.error("Error al obtener contenedores:", err);
      // Si el error es SUDO_PASSWORD_REQUIRED, solicitar contraseña
      if (dockerSession.current === sessionId && err?.message?.includes("SUDO_PASSWORD_REQUIRED")) {
        setSudoPasswordSessionId(sessionId);
      }
    }
  };

  const fetchStats = async () => {
    try {
      const res = await GetDockerStats(sessionId);
      if (!res) return;
      // Index by container ID (short, 12 chars) for O(1) lookup
      const map = {};
      for (const s of res) map[s.id] = s;
      setDockerStats(map);
    } catch (_) { }
  };

  const requestContainerAction = (container, action) => {
    if (!sessionId || dockerControl.busy) return;
    setContainerAction({ sessionId, id: container.id, name: container.names || container.id, action });
  };

  const confirmContainerAction = () => {
    if (!pendingContainerAction || dockerControl.busy) return;
    const { id, action } = pendingContainerAction;
    setContainerAction(null);
    dockerControl.run(async () => {
      await ToggleContainer(sessionId, id, action);
      if (dockerSession.current === sessionId) await fetchContainers();
    }, t("panel.dockerControl.pending"), t("panel.dockerControl.failed"));
  };

  // Manejar envío de contraseña sudo
  // Android: no native windows, so these open full screen inside the app.
  const openContainerLogs = (c) => {
    if (!usesInAppWindows) return OpenDockerLogWindow(sessionId, c.id, c.names).catch(console.error);
    return Call.ByName("main.App.DockerLogURL", sessionId, c.id, c.names)
      .then((url) => openInAppWindow({ kind: "url", icon: "log", url, title: c.names, sessionID: sessionId }))
      .catch(console.error);
  };
  const openDbExplorer = (db) => {
    if (!usesInAppWindows) return OpenDbExplorerWindow(sessionId, db.name, db.port);
    return Call.ByName("main.App.DbExplorerURL", sessionId, db.name, db.port)
      .then((url) => openInAppWindow({ kind: "url", icon: "db", url, title: `${db.name}:${db.port}`, sessionID: sessionId }))
      .catch(console.error);
  };

  const handleSudoPasswordSubmit = async (password) => {
    await SetSudoPassword(sessionId, password);
    setSudoPasswordSessionId((pending) => pending === sessionId ? null : pending);
    // Reintentar obtener contenedores
    await fetchContainers();
  };

  const showDockerSudoPrompt =
    !collapsed && activeTab === "docker" && sessionId && sudoPasswordSessionId === sessionId;

  return (
    <div
      className={`bottom-panel is-${mode}`}
      style={{
        background: "var(--bg-elevated)",
        borderTop: "1px solid var(--border)",
        display: "flex",
        flexDirection: "column",
        ...(phone && collapsed
          ? { display: "none" }
          : collapsed
          ? { flex: "0 0 auto", height: "auto", minHeight: 0 }
          : fullscreen
            ? { position: "absolute", inset: 0, zIndex: 30, flex: "1 1 auto", height: "auto", minHeight: 0 }
            : { flex: 0.3, minHeight: "270px" }),
      }}
    >
      {/* CABECERA DE PESTAÑAS */}
      <div
        className="bottom-tabs"
        style={{
          display: "flex",
          borderBottom: "1px solid var(--border)",
          background: "var(--bg-elevated)",
          flexShrink: 0,
        }}
      >
        <div className="bottom-tab-list">
        {visibleTabs.map((tab) => {
          const locked = tab.pro && !isPro;
          const isActive = activeTab === tab.id;
          return (
            <div
              key={tab.id}
              className={isActive ? "bottom-tab active" : "bottom-tab"}
              onClick={() => {
                if (locked) return onUpgrade?.();
                setActiveTab(tab.id);
                if (collapsed) setPanelMode(isPhone() ? "fullscreen" : "docked");
              }}
              data-tooltip={locked ? t("panel.proOnly") : undefined}
              style={{
                padding: "10px 16px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: isActive ? "600" : "400",
                color: locked
                  ? "var(--text-muted)"
                  : isActive ? "var(--accent)" : "var(--text-secondary)",
                borderBottom: isActive
                  ? "2px solid var(--accent)"
                  : "2px solid transparent",
                display: "flex",
                alignItems: "center",
                gap: "5px",
                opacity: locked ? 0.6 : 1,
              }}
            >
              {tab.icon}
              {t(tab.labelKey)}
              {locked && (
                <span style={{ fontSize: 9, marginLeft: 2, opacity: 0.8 }}>
                  <FaLock />
                </span>
              )}
              {tab.id === "transfers" &&
                Object.values(transfers).filter((t) => t.status === "active").length > 0 && (
                  <span
                    className="badge-active-count"
                    style={{
                      marginLeft: "4px",
                      background: "var(--accent)",
                      color: "#fff",
                      borderRadius: "10px",
                      padding: "1px 6px",
                      fontSize: "10px",
                    }}
                  >
                    {Object.values(transfers).filter((t) => t.status === "active").length}
                  </span>
                )}
            </div>
          );
        })}
        </div>

        <div className="bottom-tab-actions">
          {activeTab === "tunnels" && (
            <button
              className="bottom-action-btn"
              onClick={openCreateModal}
              style={{
                background: "var(--accent)",
                color: "#fff",
                border: "none",
                fontWeight: "600",
              }}
            >
              <FaPlus /> {t("panel.newTunnel")}
            </button>
          )}
          {activeTab === "logs" && (
            <button
              className="bottom-action-btn"
              onClick={() => setLogs([])}
              style={{
                fontWeight: "600",
              }}
            >
              <FaTrash /> {t("panel.clear")}
            </button>
          )}
          {activeTab === "docker" && (
            <button
              className="bottom-action-btn"
              aria-label={t("panel.dockerExplorer")}
              data-tooltip={t("panel.dockerExplorer")}
              disabled={dockerOpen.busy}
              onClick={() => dockerOpen.run(() => usesInAppWindows ? openInAppWindow({ kind: "docker-explorer", sessionID: sessionId, title: t("panel.dockerExplorer") }) : Call.ByName("main.App.OpenDockerExplorerWindow", sessionId), t("panel.response.opening"), t("panel.response.openFailed"))}
            >
              <FaDocker /> 
            </button>
          )}
          {showPanelSearch && (
            <div className="ports-search-wrap">
              <FaSearch />
              <input
                className="ports-search-input"
                value={panelSearch}
                onChange={(e) => setPanelSearch(e.target.value)}
                placeholder={searchPlaceholder}
              />
            </div>
          )}
          {(activeTab === "tunnels" || activeTab === "docker" || activeTab === "ports" || activeTab === "databases" || activeTab === "virtualbox") && (
            <button
              aria-label={t("common.refresh")}
              data-tooltip={t("common.refresh")}
              className="bottom-action-btn"
              onClick={
                activeTab === "tunnels" ? fetchTunnels :
                  activeTab === "ports" ? fetchPorts :
                    activeTab === "databases" ? fetchDatabases :
                      activeTab === "virtualbox" ? fetchVMs :
                        fetchContainers
              }
            >
              <FaRedoAlt />
            </button>
          )}
          {!fullscreen && !isPhone() && collapsed && (
            <button className="bottom-action-btn panel-mode-btn" onClick={() => setPanelMode("docked")} aria-label={t("panel.openDocked")} data-tooltip={t("panel.openDocked")}>
              <FaChevronUp />
            </button>
          )}
          {!collapsed && (
            <button className="bottom-action-btn panel-mode-btn" onClick={() => setPanelMode("collapsed")} aria-label={t("panel.collapse")} data-tooltip={t("panel.collapse")}>
              <FaChevronDown />
            </button>
          )}
          {!fullscreen && (
            <button
              className="bottom-action-btn panel-mode-btn"
              onClick={() => setPanelMode("fullscreen")}
              aria-label={t("panel.openFullscreen")}
              data-tooltip={t("panel.openFullscreen")}
            >
              <FaExpand />
            </button>
          )}
          {fullscreen && !isPhone() && (
            <button className="bottom-action-btn panel-mode-btn" onClick={() => setPanelMode("docked")} aria-label={t("panel.exitFullscreen")} data-tooltip={t("panel.exitFullscreen")}>
              <FaCompress />
            </button>
          )}
        </div>
      </div>

      {/* CONTENIDO DE LA PESTAÑA ACTIVA CON SCROLL INDEPENDIENTE (Ajustado a 320px de visualización cómoda) */}
      <div
        className="bottom-content"
        style={{
          ...(collapsed
            ? { display: "none" }
            : fullscreen
              ? { flex: 1, minHeight: 0 }
              : { height: "320px" }),
          overflowY: "auto",
          background: "var(--bg-white)",
          position: "relative",
        }}
      >
        {/* PESTAÑA: LOGS */}
        {activeTab === "docker" && !showDockerSudoPrompt && <>
          <ResponseMessage {...dockerOpen.response} />
          <ResponseMessage {...dockerControl.response} />
        </>}
        {activeTab === "logs" && (
          <div
            className="logs-tab-content"
            style={{
              padding: "12px"
            }}
          >
            {logs.length === 0 ? (
              <div
                className="empty-state"
                style={{
                  color: "var(--text-muted)",
                  textAlign: "center",
                  padding: "40px",
                }}
              >
                {t("panel.noLogs")}
              </div>
            ) : (
              logs.map((l, i) => (
                <div
                  className="log-line"
                  key={i}
                  style={{ display: "flex", gap: "10px", marginBottom: "4px" }}
                >
                  <span
                    className="log-time"
                    style={{ color: "var(--text-muted)" }}
                  >
                    [{l.time}]
                  </span>
                  <span
                    className={`log-badge ${l.type?.toLowerCase()}`}
                    style={{
                      color: "var(--accent)",
                      fontWeight: "bold",
                      minWidth: "60px",
                    }}
                  >
                    {l.type}
                  </span>
                  <span
                    className={`log-msg ${l.cls}`}
                    style={{
                      color:
                        l.cls === "success"
                          ? "var(--green)"
                          : l.cls === "warn"
                            ? "var(--yellow)"
                            : l.cls === "error"
                              ? "var(--red)"
                              : "var(--text-primary)",
                    }}
                  >
                    {l.msg}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
        {/* PESTAÑA: TRANSFERS */}
        {activeTab === "transfers" && (
          <TransferList transfers={transfers} />
        )}
        {/* PESTAÑA: TUNNELS */}
        {activeTab === "tunnels" && (
          <div className="tunnels-tab-content" style={{ padding: "12px" }}>
            {tunnelLoadError && <ResponseMessage severity="error" message={t("panel.tunnelError", { error: String(tunnelLoadError) })} />}
            {tunnels.length === 0 ? (
              <div
                className="empty-state"
                style={{
                  color: "var(--text-muted)",
                  textAlign: "center",
                  padding: "40px",
                }}
              >
                {t("panel.noTunnels")}
              </div>
            ) : (
              <table className="panel-table panel-table-tunnels">
                <thead>
                  <tr>
                    <th>{t("panel.localPort")}</th>
                    <th>{t("panel.remoteDestination")}</th>
                    <th>{t("panel.status")}</th>
                    <th style={{ textAlign: "right", paddingRight: 0 }}>
                      {t("panel.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tunnels.map((tunnel) => (
                    <tr key={tunnel.id}>
                      <td
                        style={{
                          fontWeight: "600",
                          color: "var(--blue)",
                        }}
                      >
                        127.0.0.1:{tunnel.localPort}
                      </td>
                      <td style={{ color: "var(--text-primary)" }}>
                        {tunnel.remoteHost}:{tunnel.remotePort}
                      </td>
                      <td>
                        <span
                          style={{
                            padding: "3px 8px",
                            borderRadius: "12px",
                            fontSize: "11px",
                            fontWeight: "500",
                            backgroundColor: tunnel.active
                              ? "rgba(34,197,94,0.12)"
                              : "rgba(107,114,128,0.1)",
                            color: tunnel.active
                              ? "var(--green)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {tunnel.active ? t("panel.listening") : t("panel.inactive")}
                        </span>
                      </td>
                      <td style={{ textAlign: "right", paddingRight: 0 }}>
                        <button
                          onClick={() => handleToggleTunnel(tunnel)}
                          style={{
                            padding: "3px 10px",
                            cursor: "pointer",
                            backgroundColor: tunnel.active
                              ? "var(--red)"
                              : "var(--green)",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "11px",
                            fontWeight: "600",
                            marginRight: "6px",
                          }}
                        >
                          {tunnel.active ? t("panel.turnOff") : t("panel.turnOn")}
                        </button>
                        <button
                          onClick={() => openEditModal(tunnel)}
                          style={{
                            background: "none",
                            border: "1px solid var(--border)",
                            color: "var(--text-secondary)",
                            borderRadius: "4px",
                            padding: "2px 6px",
                            cursor: "pointer",
                            fontSize: "11px",
                            marginRight: "4px",
                          }}
                          aria-label={t("common.edit")}
                          data-tooltip={t("common.edit")}
                        >
                          <FaEdit />
                        </button>
                        <button
                          onClick={() => handleDeleteTunnel(tunnel.id)}
                          style={{
                            background: "none",
                            border: "1px solid var(--border)",
                            color: "var(--text-secondary)",
                            borderRadius: "4px",
                            padding: "2px 6px",
                            cursor: "pointer",
                            fontSize: "11px",
                          }}
                          aria-label={t("common.delete")}
                          data-tooltip={t("common.delete")}
                        >
                          <FaTrash />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
        {/* PESTAÑA: PORTS */}
        {activeTab === "ports" && (
          <div className="ports-tab-content" style={{ padding: "12px" }}>
            {ports.length === 0 ? (
              <div style={{ color: "var(--text-muted)", textAlign: "center", padding: "40px" }}>
                {t("panel.noPorts")}
              </div>
            ) : visiblePorts.length === 0 ? (
              <div style={{ color: "var(--text-muted)", textAlign: "center", padding: "40px" }}>
                {t("panel.noPortResults")}
              </div>
            ) : (
              <table className="panel-table panel-table-ports">
                <thead>
                  <tr >
                    <th style={{ textAlign: "left", width: "70px" }}>
                      <button className="panel-sort-btn" onClick={() => handlePortSort("proto")}>
                        {t("panel.protocol")}
                        <span className="panel-sort-icon">{sortIcon(portSort, "proto")}</span>
                      </button>
                    </th>
                    <th style={{ textAlign: "left", width: "80px" }}>
                      <button className="panel-sort-btn" onClick={() => handlePortSort("port")}>
                        {t("connection.port")}
                        <span className="panel-sort-icon">{sortIcon(portSort, "port")}</span>
                      </button>
                    </th>
                    <th style={{ textAlign: "left" }}>{t("panel.address")}</th>
                    <th style={{ textAlign: "left" }}>
                      <button className="panel-sort-btn" onClick={() => handlePortSort("process")}>
                        {t("panel.process")}
                        <span className="panel-sort-icon">{sortIcon(portSort, "process")}</span>
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePorts.map((p, i) => (
                    <tr key={i} >
                      <td>
                        <span className={`port-proto-badge ${p.proto.toLowerCase()}`}>
                          {p.proto}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: "var(--accent)", fontFamily: "monospace" }}>
                        {p.port}
                      </td>
                      <td style={{ color: "var(--text-secondary)", fontFamily: "monospace", fontSize: "11px" }}>
                        {p.address}
                      </td>
                      <td style={{ color: p.process === "-" ? "var(--text-muted)" : "var(--text-primary)", fontWeight: p.process !== "-" ? 500 : 400 }}>
                        {p.process}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
        {/* PESTAÑA: DOCKER */}
        {showDockerSudoPrompt && (
          <SudoPasswordModal
            key={sessionId}
            onClose={() => setSudoPasswordSessionId(null)}
            onSubmit={handleSudoPasswordSubmit}
          />
        )}
        {activeTab === "docker" && !showDockerSudoPrompt && (
          <div
            className="docker-tab-content"
            style={{
              padding: "12px",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
            }}
          >
            {containers.length === 0 ? (
              <div
                className="empty-state"
                style={{
                  color: "var(--text-muted)",
                  textAlign: "center",
                  padding: "40px",
                }}
              >
                {t("panel.noContainers")}
              </div>
            ) : sortedContainers.length === 0 ? (
              <div
                className="empty-state"
                style={{
                  color: "var(--text-muted)",
                  textAlign: "center",
                  padding: "40px",
                }}
              >
                {t("panel.noContainerResults")}
              </div>
            ) : (
              <>
                <div className="panel-list-header">
                  <div style={{ flex: "1 1 20%" }}>
                    <button className="panel-sort-btn" onClick={() => handleDockerSort("name")}>
                      {t("panel.container")}
                      <span className="panel-sort-icon">{sortIcon(dockerSort, "name")}</span>
                    </button>
                  </div>
                  <div style={{ flex: "1 1 15%", minWidth: 0 }}>
                    <button className="panel-sort-btn" onClick={() => handleDockerSort("stack")}>
                      {t("panel.stack")}
                      <span className="panel-sort-icon">{sortIcon(dockerSort, "stack")}</span>
                    </button>
                  </div>
                  <div style={{ flex: "1 1 20%" }}>
                    <button className="panel-sort-btn" onClick={() => handleDockerSort("state")}>
                      {t("panel.status")}
                      <span className="panel-sort-icon">{sortIcon(dockerSort, "state")}</span>
                    </button>
                  </div>
                  <div style={{ flex: "1 1 25%" }}>
                    <button className="panel-sort-btn" onClick={() => handleDockerSort("ports")}>
                      {t("panel.ports")}
                      <span className="panel-sort-icon">{sortIcon(dockerSort, "ports")}</span>
                    </button>
                  </div>
                  <div style={{ flex: "1 1 15%" }}>{t("panel.stats")}</div>
                  <div style={{ flex: "0 0 86px", textAlign: "right" }}>{t("panel.actions")}</div>
                </div>
                {sortedContainers
                  .map((c) => {
                    const isRunning = c.state === "running";
                    const toggleAction = isRunning ? "stop" : "start";
                    const st = dockerStats[c.id.slice(0, 12)] || dockerStats[c.id] || null;

                    return (
                    <div
                      key={c.id}
                      className="panel-list-row"
                    >
                      {/* 1. IDENTIFICACIÓN DEL CONTENEDOR (Nombre e Imagen) */}
                      <div
                        style={{
                          flex: "1 1 20%",
                          minWidth: 0,
                          display: "flex",
                          flexDirection: "column",
                          gap: "2px",
                        }}
                      >
                        <span
                          style={{
                            fontWeight: "600",
                            fontSize: "13px",
                            color: isRunning
                              ? "var(--green)"
                              : "var(--text-secondary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {c.names}
                        </span>
                        <span
                          style={{
                            fontFamily: "var(--font-mono, monospace)",
                            fontSize: "10.5px",
                            color: "var(--text-muted)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={c.image}
                        >
                          {c.image}
                        </span>
                      </div>

                      <div
                        style={{ flex: "1 1 15%", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                        title={c.stack}
                      >
                        {c.stack || "-"}
                      </div>

                      {/* 2. ESTADO INTEGRADO (Badge + Mensaje juntos en un bloque) */}
                      <div
                        style={{
                          flex: "1 1 20%",
                          minWidth: 0,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "flex-start",
                          gap: "3px",
                        }}
                      >
                        <span
                          style={{
                            padding: "2px 6px",
                            borderRadius: "4px",
                            fontSize: "10px",
                            fontWeight: "700",
                            textTransform: "uppercase",
                            letterSpacing: "0.5px",
                            backgroundColor: isRunning
                              ? "rgba(34,197,94,0.12)"
                              : "rgba(239,68,68,0.12)",
                            color: isRunning ? "var(--green)" : "var(--red)",
                            display: "inline-block",
                          }}
                        >
                          {c.state}
                        </span>
                        {c.status && (
                          <span
                            style={{
                              fontSize: "11px",
                              color: "var(--text-secondary)",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                            title={c.status}
                          >
                            {c.status}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          flex: "1 1 25%",
                          minWidth: 0,
                          display: "flex",
                          flexDirection: "column",
                          gap: "2px",
                        }}>
                        {c.ports && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "3px", marginTop: "2px" }}>
                            {c.ports.split(", ").filter(Boolean).map((mapping) => {
                              const href = dockerPortURL(mapping, remoteHost);
                              const label = mapping.replace(/^0\.0\.0\.0:/, "").replace(/->(\d+)\/tcp$/, " -> $1");
                              return href ? (
                                <a key={mapping} className="docker-port-badge" href={href}
                                  onClick={openDockerPort} onAuxClick={(event) => {
                                    if (event.button === 1) openDockerPort(event);
                                  }}>
                                  {label}
                                </a>
                              ) : <span key={mapping} className="docker-port-badge">{label}</span>;
                            })}
                          </div>
                        )}
                      </div>
                      <div style={{
                        flex: "1 1 15%",
                        minWidth: 0,
                        display: "flex",
                        flexDirection: "column",
                        gap: "2px",
                      }}>
                        {/* Stats de CPU y RAM (solo contenedores running) */}
                        {st && (
                          <div style={{ display: "flex", gap: 10, marginTop: 4, flexWrap: "wrap" }}>
                            <StatPill
                              label="CPU: "
                              value={st.cpuPerc}
                              warn={parseFloat(st.cpuPerc) > 80}
                              icon={<PiCpuFill />}
                            />
                            <StatPill
                              label="RAM: "
                              value={st.memUsage}
                              sub={st.memPerc}
                              warn={parseFloat(st.memPerc) > 80}
                              icon={<PiMemoryFill />}
                            />
                          </div>
                        )}
                      </div>
                      {/* 3. ACCIÓN DE CONTROL (Fijada a la derecha) */}
                      <div
                        style={{
                          flex: "0 0 auto",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                        }}
                      >
                        <button
                          aria-label={t("panel.viewDockerLogs")}
                          data-tooltip={t("panel.viewDockerLogs")}
                          onClick={() => openContainerLogs(c)}
                          style={{
                            padding: "5px 7px",
                            cursor: "pointer",
                            backgroundColor: "transparent",
                            color: "var(--text-secondary)",
                            border: "1px solid var(--border-subtle)",
                            borderRadius: "4px",
                            fontSize: "12px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            transition: "all 0.15s",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = "var(--accent)";
                            e.currentTarget.style.color = "var(--accent)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = "var(--border-subtle)";
                            e.currentTarget.style.color = "var(--text-secondary)";
                          }}
                        >
                          <LuLogs />
                        </button>
                        <button
                          aria-label={t("panel.dockerControl." + toggleAction)}
                          data-tooltip={t("panel.dockerControl." + toggleAction)}
                          disabled={dockerControl.busy}
                          onClick={() => requestContainerAction(c, toggleAction)}
                          style={{
                            padding: "5px 5px",
                            cursor: "pointer",
                            backgroundColor: isRunning
                              ? "var(--red)"
                              : "var(--green)",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "11px",
                            fontWeight: "600",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "4px",
                            boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                            transition: "opacity 0.15s",
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.opacity = "0.85")
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.opacity = "1")
                          }
                        >
                          {isRunning ? <FaStop /> : <FaPlay />}
                        </button>
                        <button
                          aria-label={t("panel.dockerControl.restart")}
                          data-tooltip={t("panel.dockerControl.restart")}
                          disabled={dockerControl.busy}
                          onClick={() => requestContainerAction(c, "restart")}
                          style={{
                            padding: "5px 5px",
                            cursor: "pointer",
                            backgroundColor: "var(--yellow)",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "11px",
                            fontWeight: "600",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "4px",
                            boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                            transition: "opacity 0.15s",
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.opacity = "0.85")
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.opacity = "1")
                          }
                        >
                          <GrRefresh />
                        </button>
                      </div>
                    </div>
                    );
                  })}
              </>
            )}
          </div>
        )}

        {/* ===================== TAB: VIRTUALBOX ===================== */}
        {activeTab === "virtualbox" && (
          <div style={{ padding: "12px", display: "flex", flexDirection: "column", gap: 6 }}>
            {vboxError ? (
              <div style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>
                <FaDesktop style={{ fontSize: 28, opacity: 0.3, display: "block", margin: "0 auto 10px" }} />
                {t("panel.virtualboxUnavailable")}
                <div style={{ fontSize: 11, marginTop: 6, opacity: 0.7 }}>{vboxError}</div>
              </div>
            ) : vms.length === 0 ? (
              <div style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>
                {t("panel.noVms")}
              </div>
            ) : sortedVms.length === 0 ? (
              <div style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>
                {t("panel.noVmResults")}
              </div>
            ) : (
              <>
                <div className="panel-list-header">
                  <div style={{ flex: "1 1 20%" }}>
                    <button className="panel-sort-btn" onClick={() => handleVboxSort("name")}>
                      {t("panel.machine")}
                      <span className="panel-sort-icon">{sortIcon(vboxSort, "name")}</span>
                    </button>
                  </div>
                  <div style={{ flex: "1" }}>
                    <button className="panel-sort-btn" onClick={() => handleVboxSort("state")}>
                      {t("panel.status")}
                      <span className="panel-sort-icon">{sortIcon(vboxSort, "state")}</span>
                    </button>
                  </div>
                  <div style={{ flex: "1" }}>{t("panel.specs")}</div>
                  <div style={{ flex: "2", textAlign: "right" }}>{t("panel.actions")}</div>
                </div>
                {sortedVms.map(vm => {
                  console.log("VM:", vm);
              const isRunning = vm.state === "running";
              const isPaused = vm.state === "paused";
              const isSaved = vm.state === "saved";
              const isStopped = vm.state === "stopped" || vm.state === "aborted";
              const isStuck = isRunning || isPaused; // can force-stop
              const isLoading = vboxActionLoading?.startsWith(vm.name + ":");

              const stateColor = isRunning ? "var(--green)"
                : isPaused ? "var(--yellow)"
                  : isSaved ? "#60a5fa"
                    : vm.state === "error" || vm.state === "aborted" ? "var(--red)"
                      : "var(--text-muted)";

              const stateBg = isRunning ? "rgba(34,197,94,0.12)"
                : isPaused ? "rgba(250,204,21,0.12)"
                  : isSaved ? "rgba(96,165,250,0.12)"
                    : vm.state === "error" || vm.state === "aborted" ? "rgba(239,68,68,0.12)"
                      : "rgba(107,114,128,0.1)";

              const ram = vm.memoryMb >= 1024
                ? `${(vm.memoryMb / 1024).toFixed(vm.memoryMb % 1024 === 0 ? 0 : 1)} GB`
                : vm.memoryMb > 0 ? `${vm.memoryMb} MB` : null;

              return (
                <div
                  key={vm.uuid || vm.name}
                  className="panel-list-row"
                  style={{ opacity: isLoading ? 0.65 : 1 }}
                >
                  <div
                    style={{
                      flex: "1 1 20%",
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: "2px",
                    }}>
                    <FaDesktop style={{ color: stateColor, fontSize: 14, flexShrink: 0 }} />

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontWeight: 700, fontSize: 13, color: "var(--text-primary)",
                        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"
                      }}>
                        {vm.name}
                      </div>
                      {vm.uuid && (
                        <div style={{
                          fontSize: 9.5, fontFamily: "monospace", color: "var(--text-muted)",
                          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: 1
                        }}>
                          {vm.uuid}
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{
                    flex: "1",
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: "2px",
                  }}>
                    <span
                      style={{
                        padding: "2px 8px", borderRadius: 4, flexShrink: 0,
                        fontSize: "10px",
                        fontWeight: "700",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        background: stateBg, color: stateColor,
                        display: "inline-block",
                      }}
                    >
                      {vm.state}
                    </span>
                  </div>
                  {/* ── Specs ── */}
                  <div
                    style={{
                      flex: "1",
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: "2px",
                    }}>
                    {ram && <Spec icon={<PiMemoryFill />} label={ram} />}
                    {vm.cpus > 0 && <Spec icon={<PiCpuFill />} label={`${vm.cpus} vCPU${vm.cpus !== 1 ? "s" : ""}`} />}
                    {vm.os && <Spec icon={<PiDiscBold />} label={vm.os} />}
                    {vm.ip && <Spec icon={<TbNetwork />} label={vm.ip} mono />}
                    {vm.autostart && <Spec icon={<MdOutlineFlashAuto />} label={t("panel.autostart")} />}
                    {isRunning && !vm.ip && (
                      <Spec icon={<TbNetwork />} label={t("panel.ipUnavailable")} muted />
                    )}
                  </div>

                  {/* ── Acciones ── */}
                  <div
                    style={{
                      flex: "2",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      gap: "6px",
                    }}>
                    {(isStopped || isSaved) && (
                      <>
                        <ActionBtn title={t("panel.startGui")} color="var(--green)"
                          disabled={isLoading} onClick={() => handleVMAction(vm.name, "start-gui")}>
                          <FaDesktop style={{ marginRight: 4 }} /> GUI
                        </ActionBtn>
                        <ActionBtn title={t("panel.startHeadless")} color="var(--accent)"
                          disabled={isLoading} onClick={() => handleVMAction(vm.name, "start-headless")}>
                          <TbBackground style={{ marginRight: 4 }} /> Headless
                        </ActionBtn>
                      </>
                    )}
                    {isRunning && (
                      <>
                        <ActionBtn title={t("panel.pause")} color="var(--yellow)" disabled={isLoading}
                          onClick={() => handleVMAction(vm.name, "pause")}>
                          <FaPause style={{ marginRight: 4 }} /> {t("panel.pause")}
                        </ActionBtn>
                        <ActionBtn title={t("panel.saveStateHelp")} color="#60a5fa" disabled={isLoading}
                          onClick={() => handleVMAction(vm.name, "savestate")}>
                          <FaSave style={{ marginRight: 4 }} /> {t("panel.saveState")}
                        </ActionBtn>
                        <ActionBtn title={t("panel.restartHelp")} color="var(--yellow)"
                          disabled={isLoading} onClick={() => handleVMAction(vm.name, "reset")}>
                          <GrFormRefresh style={{ marginRight: 4 }} /> {t("panel.restart")}
                        </ActionBtn>
                        <ActionBtn title={t("panel.shutdownHelp")} color="var(--red)"
                          disabled={isLoading} onClick={() => handleVMAction(vm.name, "stop-acpi")}>
                          <FaStop style={{ marginRight: 4 }} /> {t("panel.shutdown")}
                        </ActionBtn>
                      </>
                    )}
                    {isPaused && (
                      <ActionBtn title={t("panel.resumeHelp")} color="var(--green)" disabled={isLoading}
                        onClick={() => handleVMAction(vm.name, "resume")}>
                        <FaPlay style={{ marginRight: 4 }} /> {t("panel.resume")}
                      </ActionBtn>
                    )}
                    {/* Forzar apagado — siempre visible si la VM no está detenida */}
                  {isStuck && (
                      <ActionBtn
                        title={t("panel.forceStopHelp")}
                        color="var(--red)"
                        disabled={isLoading}
                        onClick={() => setForceStopTarget(vm)}
                      >
                        &nbsp;<TiFlashOutline /> &nbsp;
                      </ActionBtn>
                  )}
                  </div>


                </div>
              );
                })}
              </>
            )}
          </div>
        )}

        {/* ===================== TAB: DATABASES ===================== */}
        {activeTab === "databases" && !isPro && (
          <div style={{
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            height: "100%", gap: 12, padding: "12px", textAlign: "center",
          }}>
            <FaDatabase style={{ fontSize: 28, color: "var(--text-muted)", opacity: 0.5 }} />
            <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text-primary)" }}>
              {t("panel.databaseExplorerPro")}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", maxWidth: 280, lineHeight: 1.6 }}>
              {t("panel.databaseExplorerProHelp")}
            </div>
            <button
              onClick={onUpgrade}
              style={{
                marginTop: 4, padding: "6px 18px", borderRadius: 8,
                background: "var(--accent)", color: "#fff",
                border: "none", cursor: "pointer", fontSize: 12, fontWeight: 600,
              }}
            >
              {t("panel.viewPlans")} <FaArrowRight style={{ marginLeft: 6 }} />
            </button>
          </div>
        )}
        {activeTab === "databases" && isPro && (
          <div className="docker-tab-content" style={{ padding: "12px" }}>
            {databases.length === 0 ? (
              <div style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                {t("panel.noDatabases")}
              </div>
            ) : sortedDatabases.length === 0 ? (
              <div style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                {t("panel.noDatabaseResults")}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <div className="panel-list-header">
                  <div style={{ flex: "0 0 20px" }} />
                  <div style={{ flex: "1 1 0" }}>
                    <button className="panel-sort-btn" onClick={() => handleDatabaseSort("name")}>
                      {t("panel.database")}
                      <span className="panel-sort-icon">{sortIcon(databaseSort, "name")}</span>
                    </button>
                  </div>
                  <div style={{ flex: "0 0 92px", textAlign: "right" }}>
                    <button className="panel-sort-btn right" onClick={() => handleDatabaseSort("port")}>
                      {t("connection.port")}
                      <span className="panel-sort-icon">{sortIcon(databaseSort, "port")}</span>
                    </button>
                  </div>
                  <div style={{ flex: "0 0 112px", textAlign: "right" }}>{t("panel.source")}</div>
                </div>
                {sortedDatabases.map((db, i) => {
                  const isDocker = db.source === "docker";
                  const dbMeta = DB_TYPES[db.name] || {};
                  const color = dbMeta.color || "var(--accent)";
                  const Icon = dbMeta.icon || FaDatabase;
                  return (
                    <div
                      key={i}
                      className="panel-list-row"
                    >
                      {/* Icono */}
                      <div style={{ fontSize: "20px", color, flexShrink: 0 }}>
                        <Icon />
                      </div>

                      {/* Info principal */}
                      <div style={{ flex: "1 1 0", minWidth: 0 }}>
                        <div style={{ fontWeight: "600", fontSize: "13px", color: "var(--text-primary)", marginBottom: "2px" }}>
                          {db.name}
                        </div>
                        {isDocker && db.container && (
                          <div style={{ fontSize: "10.5px", fontFamily: "var(--font-mono, monospace)", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {db.container}
                            {db.image && <span style={{ opacity: 0.6 }}> · {db.image}</span>}
                          </div>
                        )}
                      </div>

                      {/* Puerto */}
                      <div style={{ textAlign: "right", flex: "0 0 92px" }}>
                        {db.port > 0 ? (
                          <>
                          <div style={{ fontFamily: "var(--font-mono, monospace)", fontSize: "13px", fontWeight: "600", color }}>
                            {db.port}
                          </div>
                          {db.address && !db.address.startsWith("0.0.0.0") && (
                            <div style={{ fontSize: "9.5px", fontFamily: "var(--font-mono, monospace)", color: "var(--text-muted)" }}>
                              {db.address}
                            </div>
                          )}
                          </>
                        ) : (
                          <span style={{ color: "var(--text-muted)" }}>-</span>
                        )}
                      </div>

                      {/* Fuente badge + Explorar */}
                      <div style={{ flex: "0 0 112px", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" }}>
                        <span style={{
                          padding: "2px 8px",
                          borderRadius: "4px",
                          fontSize: "10px",
                          fontWeight: "700",
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                          backgroundColor: isDocker ? "rgba(59,130,246,0.15)" : "rgba(34,197,94,0.12)",
                          color: isDocker ? "#60a5fa" : "var(--green)",
                        }}>
                          {isDocker ? "Docker" : t("panel.system")}
                        </span>
                        {dbManagerEnabled && (
                          <button
                            style={{
                              display: "flex", alignItems: "center", gap: "4px",
                              padding: "3px 10px", borderRadius: "4px",
                              border: "1px solid var(--border-subtle)",
                              background: "transparent",
                              color: "var(--text-secondary)",
                              fontSize: "11px", cursor: "pointer",
                            }}
                            onClick={() => openDbExplorer(db)}
                          >
                            <FaSearch style={{ fontSize: 9 }} /> {t("panel.explore")}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <TunnelModal
        open={isModalOpen}
        editingTunnelId={editingTunnelId}
        formLocalPort={formLocalPort}
        setFormLocalPort={setFormLocalPort}
        formRemoteHost={formRemoteHost}
        setFormRemoteHost={setFormRemoteHost}
        formRemotePort={formRemotePort}
        setFormRemotePort={setFormRemotePort}
        onSubmit={handleSaveTunnel}
        onClose={() => setIsModalOpen(false)}
      />
      <AlertModal
        open={!!alertModal}
        title={alertModal?.title}
        message={alertModal?.message}
        onClose={() => setAlertModal(null)}
      />

      <Modal open={!!pendingContainerAction} onClose={() => setContainerAction(null)}>
        {pendingContainerAction && <>
          <div className="modal-header">
            <h2>docker {pendingContainerAction.action}</h2>
          </div>
          <div className="modal-body">
            <p>{t("panel.dockerControl.confirm", { name: pendingContainerAction.name })}</p>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={() => setContainerAction(null)}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-primary" onClick={confirmContainerAction}>
              {t("common.confirm")}
            </button>
          </div>
        </>}
      </Modal>

      <Modal open={!!deleteTunnelTarget} onClose={() => setDeleteTunnelTarget(null)}>
        <div>
          <div className="modal-header">
            <h2>{t("panel.deleteTunnelConfirm")}</h2>
          </div>
          <div className="modal-footer">
            <button className="btn-secondary" onClick={() => setDeleteTunnelTarget(null)}>
              {t("common.cancel")}
            </button>
            <button className="btn-primary" onClick={confirmDeleteTunnel}>
              {t("common.confirm")}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={!!forceStopTarget} onClose={() => setForceStopTarget(null)}>
        <div>
          <div className="modal-header">
            <h2>{t("panel.forceStopConfirm", { name: forceStopTarget?.name })}</h2>
          </div>
          <div className="modal-footer">
            <button className="btn-secondary" onClick={() => setForceStopTarget(null)}>
              {t("common.cancel")}
            </button>
            <button
              className="btn-primary"
              onClick={() => {
                const vm = forceStopTarget;
                setForceStopTarget(null);
                handleVMAction(vm.name, "stop-force");
              }}
            >
              {t("common.confirm")}
            </button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
