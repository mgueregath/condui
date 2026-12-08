import { useState } from "react";
import { FaArrowDown, FaArrowUp, FaCloudDownloadAlt, FaFileCode, FaPlay, FaStop, FaRedoAlt, FaSyncAlt } from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { containerName, groupContainers } from "./explorerData";
import { stackActionCommand, stackRefreshCommands } from "./explorerApi";
import StackComposeFiles from "./StackComposeFiles";
import "./StacksView.css";

function Action({ title, icon: Icon, disabled, onClick, action, command = stackActionCommand(action) }) {
 return <button type="button" className="dx-icon" data-action={action} data-tooltip={`${command} · ${title}`} aria-label={title} disabled={disabled} onClick={onClick}><Icon aria-hidden="true" /></button>;
}

function Ports({ container }) {
 const ports = Object.entries(container.NetworkSettings.Ports || {}).flatMap(([port, bindings]) =>
  (bindings || []).map(binding => {
   const ip = binding.HostIp || "";
   return (ip.includes(":") ? "[" + ip + "]" : ip) + ":" + binding.HostPort + " -> " + port;
  })
 );
 return ports.length ? <ul className="dx-ports">{ports.map((port, index) => <li key={port + index} title={port}>{port}</li>)}</ul> : "-";
}

export default function StacksView({ sessionID, portainerServer, portainerAgent, containers, rememberedProjects, query, busy, onAction, onRefresh }) {
 const { t } = useTranslation("dockerExplorer");
 const [openStack, setOpenStack] = useState(null);
 const groups = groupContainers(containers, rememberedProjects).map(group => ({
  ...group,
  visible: group.containers.filter(container => [group.project, containerName(container), container.Config.Image].join(" ").toLowerCase().includes(query))
 })).filter(group => group.containers.length ? group.visible.length : group.project.toLowerCase().includes(query));
 return <>
  <p className="dx-note">{t("stackNote")}</p>
  {!groups.length && <p>{t("emptyContainers")}</p>}
  {groups.map(group => {
   const filesOpen = openStack === group.key;
   const title = group.project || t("ungrouped");
   const active = group.containers.filter(container => container.State.Status === "running").length;
   const deployed = group.containers.length > 0;
   const state = !deployed ? "notDeployed" : active === group.containers.length ? "running" : active ? "partial" : "stopped";
   return <article className="dx-stack" key={group.key}>
    <header className="dx-stack-heading">
     <div><h2>{title}</h2><div className="dx-summary">
      <span className={"dx-state " + state}>{t(state)}</span>
      <span>{group.type}{deployed && <>{group.type && " | "}{t("activeCount", {active, total: group.containers.length})}</>}</span>
     </div></div>
     <div className="dx-stack-actions" role="group" aria-label={t("actionsFor", {name: title})}>
      {group.type && deployed && <button type="button" className="dx-icon" aria-expanded={filesOpen}
       data-tooltip={t(filesOpen ? "compose.hide" : "compose.show")} aria-label={t(filesOpen ? "compose.hide" : "compose.show")}
       onClick={() => setOpenStack(filesOpen ? null : group.key)}><FaFileCode aria-hidden="true" /></button>}
      {group.type === "Compose" && <>
       <Action action="start" title={t("start")} icon={FaPlay} disabled={busy || active === group.containers.length} onClick={() => onAction(group.project, "start")} />
       <Action action="stop" title={t("stop")} icon={FaStop} disabled={busy || !active} onClick={() => onAction(group.project, "stop")} />
       <Action action="restart" title={t("restart")} icon={FaRedoAlt} disabled={busy || !deployed} onClick={() => onAction(group.project, "restart")} />
      </>}
      <Action command={stackRefreshCommands} title={t("refresh")} icon={FaSyncAlt} disabled={busy} onClick={onRefresh} />
      {group.type === "Compose" && <>
       <span className="dx-stack-action-divider" aria-hidden="true" />
       <Action action="pull" title={t("deploy.pull")} icon={FaCloudDownloadAlt} disabled={busy} onClick={() => onAction(group.project, "pull")} />
       <Action action="up" title={t("deploy.up")} icon={FaArrowUp} disabled={busy} onClick={() => onAction(group.project, "up")} />
       <Action action="down" title={t("deploy.down")} icon={FaArrowDown} disabled={busy || !deployed} onClick={() => onAction(group.project, "down")} />
      </>}
     </div>
    </header>
    {filesOpen && <StackComposeFiles sessionID={sessionID} portainerServer={portainerServer} portainerAgent={portainerAgent} containers={group.containers} onClose={() => setOpenStack(null)} />}
    {deployed && <div className="dx-table-wrap"><table className="dx-table dx-stacks-table">
     <colgroup><col className="dx-stack-col-container" /><col className="dx-stack-col-service" /><col className="dx-stack-col-image" /><col className="dx-stack-col-state" /><col className="dx-stack-col-ports" /></colgroup>
     <thead><tr>{["container", "service", "image", "state", "ports"].map(key => <th key={key}>{t(key)}</th>)}</tr></thead>
     <tbody>{group.visible.map(container => {
      const labels = container.Config.Labels || {};
      const running = container.State.Status === "running";
      return <tr key={container.Id}>
       <td className={"dx-container-name" + (running ? " running" : "")}><span className="dx-stack-text" title={containerName(container)}>{containerName(container)}</span></td>
       <td><span className="dx-stack-text" title={labels["com.docker.compose.service"] || labels["com.docker.swarm.service.name"] || "-"}>{labels["com.docker.compose.service"] || labels["com.docker.swarm.service.name"] || "-"}</span></td>
       <td><span className="dx-stack-text" title={container.Config.Image}>{container.Config.Image}</span></td>
       <td><span className={"dx-state " + (running ? "running" : "stopped")}>{container.State.Status}</span></td>
       <td><Ports container={container} /></td>
      </tr>;
     })}</tbody>
    </table></div>}
   </article>;
  })}
 </>;
}
