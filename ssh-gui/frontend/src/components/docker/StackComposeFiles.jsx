import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Call } from "@wailsio/runtime";
import { ReadRemoteFile, SaveRemoteFile } from "../../../bindings/ssh-gui/app";
import Modal from "../common/Modal";
import RemoteFileEditorModal from "../editor/RemoteFileEditorModal";

function composePaths(containers) {
 const paths = new Set();
 for (const { Config } of containers) {
  const labels = Config.Labels || {};
  const files = labels["com.docker.compose.project.config_files"] || "";
  const directory = labels["com.docker.compose.project.working_dir"];
  for (const entry of files.split(",")) {
   const path = entry.trim();
   if (!path || path === "-") continue;
   if (path.startsWith("/")) paths.add(path);
   else if (directory?.startsWith("/")) paths.add(directory.replace(/\/$/, "") + "/" + path);
  }
 }
 return [...paths];
}

function ComposeEditor({ sessionID, path, portainerServer, unavailable, onClose }) {
 const { t } = useTranslation();
 const [file, setFile] = useState(null);
 const [content, setContent] = useState("");
 const [confirmDiscard, setConfirmDiscard] = useState(false);
 const saving = useRef(false);

 useEffect(() => {
  let active = true;
  async function read() {
   try {
    const text = await ReadRemoteFile(sessionID, path);
    if (active) {
     setContent(text);
     setFile({ saved: text, location: path });
    }
   } catch {
    if (!active) return;
    if (portainerServer && /^\/data\/compose\/\d+\//.test(path)) {
     try {
      const remote = await Call.ByName("main.App.ReadDockerExplorerPortainerComposeFile", sessionID, path);
      if (active) {
       setContent(remote.Content);
       setFile({ saved: remote.Content, location: remote.Location, containerID: remote.ContainerID });
      }
      return;
     } catch {
      // Show the available Portainer guidance below.
     }
    }
    if (active) setFile({ failed: true });
   }
  }
  read();
  return () => { active = false; };
 }, [sessionID, path, portainerServer]);

 if (!file || file.failed) {
  return <span role="status">{t(!file ? "compose.loading" : unavailable || "compose.failed", { ns: "dockerExplorer" })}</span>;
 }

 const modified = content !== file.saved;
 async function save() {
  saving.current = true;
  try {
   if (file.containerID) {
    await Call.ByName("main.App.SaveDockerExplorerPortainerComposeFile", sessionID, path, file.containerID, content);
   } else {
    await SaveRemoteFile(sessionID, path, content);
   }
   setFile(current => ({ ...current, saved: content }));
  } finally {
   saving.current = false;
  }
 }

 function close() {
  if (saving.current) return;
  if (modified) setConfirmDiscard(true);
  else onClose();
 }

 return <>
  <RemoteFileEditorModal open sessionId={sessionID} path={file.location} content={content} modified={modified}
   onChange={setContent} onSave={save} onClose={close} />
  <Modal open={confirmDiscard} onClose={() => setConfirmDiscard(false)}>
   <div className="modal-header"><h2>{t("compose.discardConfirm", { ns: "dockerExplorer" })}</h2></div>
   <div className="modal-footer">
    <button type="button" className="btn-secondary" onClick={() => setConfirmDiscard(false)}>{t("common.cancel")}</button>
    <button type="button" className="btn-primary" onClick={() => { if (!saving.current) onClose(); }}>{t("files.discardChanges")}</button>
   </div>
  </Modal>
 </>;
}

export default function StackComposeFiles({ sessionID, containers, portainerServer, portainerAgent, onClose }) {
 const { t } = useTranslation("dockerExplorer");
 const paths = composePaths(containers);
 const [selectedPath, setSelectedPath] = useState(paths.length === 1 ? paths[0] : null);
 const unavailable = portainerAgent && (portainerServer ? "compose.local" : "compose.remote");

 return <div className="dx-compose-files">
  {!paths.length && <span role="status">{t(unavailable || "compose.missing")}</span>}
  {paths.map(path => <button type="button" className="btn-secondary dx-compose-file" key={path}
   disabled={selectedPath === path} onClick={() => setSelectedPath(path)}>
   <code>{path}</code>
  </button>)}
  {paths.includes(selectedPath) && <ComposeEditor key={JSON.stringify([sessionID, selectedPath, portainerServer])}
   sessionID={sessionID} path={selectedPath} portainerServer={portainerServer} unavailable={unavailable}
   onClose={paths.length === 1 ? onClose : () => setSelectedPath(null)} />}
 </div>;
}
