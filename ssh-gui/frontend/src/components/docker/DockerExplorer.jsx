import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FaDocker, FaSyncAlt } from "react-icons/fa";
import { getSnapshot, deleteImage, deleteVolume, deleteNetwork, controlStack, stackActionCommand, stackRefreshCommands } from "./explorerApi";
import { imageTags } from "./explorerData";
import StacksView from "./StacksView";
import ImagesView from "./ImagesView";
import VolumesView from "./VolumesView";
import NetworksView from "./NetworksView";
import ConfirmAction from "./ConfirmAction";
import "./translations";
import "./DockerExplorer.css";

const errorText = error => error?.message || String(error);

export default function DockerExplorer({ sessionID }) {
 const { t } = useTranslation("dockerExplorer");
 const [snapshot, setSnapshot] = useState({Containers: [], Images: [], Volumes: [], Networks: []});
 const [view, setView] = useState("stacks");
 const [search, setSearch] = useState("");
 const [busy, setBusy] = useState(false);
 const [status, setStatus] = useState({text: "", error: false});
 const [confirmation, setConfirmation] = useState(null);
 const locked = useRef(false);
 const refresh = useCallback(async () => {
  if (locked.current) return;
  locked.current = true; setBusy(true); setStatus({text: t("loading"), error: false});
  try {
   const data = await getSnapshot(sessionID);
   setSnapshot({Containers: data.Containers || [], Images: data.Images || [], Volumes: data.Volumes || [], Networks: data.Networks || [], PortainerServer: data.PortainerServer, PortainerAgent: data.PortainerAgent, RememberedProjects: data.RememberedProjects || []});
   setStatus({text: t("updated"), error: false});
  } catch (error) { setStatus({text: errorText(error), error: true}); }
  finally { locked.current = false; setBusy(false); }
 }, [sessionID, t]);
 useEffect(() => { refresh(); }, [refresh]);
 async function mutate(operation, success) {
  if (locked.current) return;
  locked.current = true; setBusy(true); setConfirmation(null);
  setStatus({text: t("working"), error: false});
  const errors = [];
  try { await operation(); } catch (error) { errors.push(errorText(error)); }
  try {
   const data = await getSnapshot(sessionID);
   setSnapshot({Containers: data.Containers || [], Images: data.Images || [], Volumes: data.Volumes || [], Networks: data.Networks || [], PortainerServer: data.PortainerServer, PortainerAgent: data.PortainerAgent, RememberedProjects: data.RememberedProjects || []});
  } catch (error) { errors.push(t("refreshFailed") + ": " + errorText(error)); }
  setStatus({text: errors.length ? errors.join(" ") : success, error: !!errors.length});
  locked.current = false; setBusy(false);
 }
 function stackAction(project, action) {
  if (busy) return;
  setConfirmation({
   title: stackActionCommand(action),
   description: t(action === "down" ? "deploy.downConfirm" : "stackConfirm", {name: project}),
   run: () => mutate(() => controlStack(sessionID, project, action), t("actionDone"))
  });
 }
 function requestDelete(images) {
  if (busy) return;
  setConfirmation({
   title: t("deleteTitle"), description: t("deleteDescription"),
   items: images.map(image => (imageTags(image) || t("untagged")) + " | " + image.Id),
   run: () => mutate(async () => {
    const errors = [];
    for (const image of images) {
     try { await deleteImage(sessionID, image.Id); }
     catch (error) { errors.push((imageTags(image) || image.Id) + ": " + errorText(error)); }
    }
    if (errors.length) throw new Error(errors.join(" "));
   }, t("deleted"))
  });
 }
 function requestDeleteVolumes(volumes) {
  if (busy) return;
  setConfirmation({
   title: t("deleteVolumesTitle"), description: t("deleteVolumesDescription"),
   items: volumes.map(volume => volume.Name),
   run: () => mutate(async () => {
    const errors = [];
    for (const volume of volumes) {
     try { await deleteVolume(sessionID, volume.Name); }
     catch (error) { errors.push(volume.Name + ": " + errorText(error)); }
    }
    if (errors.length) throw new Error(errors.join(" "));
   }, t("volumesDeleted"))
  });
 }
 function requestDeleteNetworks(networks) {
  if (busy) return;
  setConfirmation({
   title: t("network.delete"),
   description: t("network.confirm"),
   items: networks.map(network => network.Name),
   run: () => mutate(async () => {
    const errors = [];
    for (const network of networks) {
     try { await deleteNetwork(sessionID, network.ID); }
     catch (error) { errors.push(network.Name + ": " + errorText(error)); }
    }
    if (errors.length) throw new Error(errors.join(" "));
   }, t("network.deleted"))
  });
 }
 const query = search.trim().toLowerCase();
 return <main className="docker-explorer">
  <header className="dx-header"><h1><FaDocker aria-hidden="true" /> Docker</h1>
   <button type="button" className="btn-primary" data-tooltip={view === "stacks" ? stackRefreshCommands : undefined} disabled={busy} onClick={refresh}><FaSyncAlt aria-hidden="true" /> {t("refresh")}</button>
  </header>
  <nav className="dx-tabs" aria-label={t("views")}>
   {["stacks", "images", "volumes", "network.tab"].map(tab => <button type="button" key={tab} aria-pressed={view === tab} onClick={() => setView(tab)}>{t(tab)}</button>)}
  </nav>
  <p className={"dx-status" + (status.error ? " error" : "")} role="status" aria-live="polite">{status.text}</p>
  <input className="modern-input dx-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t("search")} aria-label={t("search")} />
  <section hidden={view !== "stacks"} aria-label={t("stacks")}>
   <StacksView sessionID={sessionID} portainerServer={snapshot.PortainerServer} portainerAgent={snapshot.PortainerAgent} containers={snapshot.Containers} rememberedProjects={snapshot.RememberedProjects} query={query} busy={busy} onAction={stackAction} onRefresh={refresh} />
  </section>
  <section hidden={view !== "images"} aria-label={t("images")}>
   <ImagesView images={snapshot.Images} containers={snapshot.Containers} query={query} busy={busy} onDelete={requestDelete} />
  </section>
  <section hidden={view !== "volumes"} aria-label={t("volumes")}>
   <VolumesView volumes={snapshot.Volumes} containers={snapshot.Containers} query={query} busy={busy} onDelete={requestDeleteVolumes} />
  </section>
  <section hidden={view !== "network.tab"} aria-label={t("network.tab")}>
   <NetworksView networks={snapshot.Networks} query={query} busy={busy} onDelete={requestDeleteNetworks} />
  </section>
  <ConfirmAction request={confirmation} onClose={() => setConfirmation(null)} onConfirm={() => confirmation?.run()} />
 </main>;
}
