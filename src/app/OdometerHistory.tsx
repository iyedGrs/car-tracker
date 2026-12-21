import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { kmFetch, loadOdometerData, type OdometerData } from "./odometer";
import { Icon } from "./ui/Icon";

type Entry = OdometerData["entries"][number];

/** Every typed odometer number, with the ones that contradict each other flagged. */
export function OdometerHistory() {
  const { t, i18n } = useTranslation("ui");
  const [data, setData] = useState<OdometerData | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => loadOdometerData().then(setData, () => setFailed(true)), []);
  useEffect(() => { void load(); }, [load]);

  const send = async (url: string, init: RequestInit) => {
    setFailed(false);
    const res = await kmFetch(url, init).catch(() => null);
    // 409 means the user read the warning and kept the old number.
    if (!res || (!res.ok && res.status !== 409)) setFailed(true);
    await load();
  };

  if (!data) return failed ? <p className="error" role="alert">{t("odo.error")}</p> : <div className="skel" style={{ height: "10rem" }} aria-busy="true" />;

  return (
    <div className="form">
      <p className="muted">{t("odo.current", { km: `${data.estimated ? "≈ " : ""}${data.current_km.toLocaleString(i18n.language)}` })}</p>
      {failed && <p className="error" role="alert">{t("odo.error")}</p>}
      <ul className="list">
        {data.entries.map((e) => <Row key={`${e.kind}-${e.id}-${e.km}`} entry={e} send={send} />)}
      </ul>
    </div>
  );
}

function Row({ entry, send }: { entry: Entry; send: (url: string, init: RequestInit) => Promise<void> }) {
  const { t, i18n } = useTranslation("ui");
  const [editing, setEditing] = useState(false);
  const [km, setKm] = useState(String(entry.km));
  const url = `/api/odometer/${entry.kind}/${entry.id}`;
  const date = entry.date.startsWith("0000") ? "" : new Date(`${entry.date}T00:00:00Z`).toLocaleDateString(i18n.language, { timeZone: "UTC" });
  const label = `${t(`odo.kind.${entry.kind}`)} ${date}`.trim();

  const save = (e: FormEvent) => {
    e.preventDefault();
    setEditing(false);
    void send(url, { method: "PUT", body: JSON.stringify({ km: Number(km) }), headers: { "Content-Type": "application/json" } });
  };

  return (
    <li className="row">
      <div className="row-main">
        <strong>{entry.km.toLocaleString(i18n.language)} km{entry.conflict && <span className="tag">{t("odo.check")}</span>}</strong>
        <span className="muted">{label}</span>
        {editing && (
          <form className="add-row" onSubmit={save}>
            <input autoFocus required type="number" inputMode="numeric" min={0} aria-label={label} value={km} onChange={(e) => setKm(e.target.value)} />
            <button className="btn btn-soft" type="submit">{t("odo.save")}</button>
          </form>
        )}
      </div>
      <button type="button" className="icon-btn subtle" aria-label={`${t("odo.edit")} · ${label}`} aria-expanded={editing} onClick={() => setEditing(!editing)}>
        <Icon name="edit" size={16} />
      </button>
      {entry.kind === "reading" && (
        <button type="button" className="icon-btn subtle" aria-label={`${t("odo.delete")} · ${label}`}
          onClick={() => { if (window.confirm(t("odo.confirmDelete"))) void send(`/api/odometer/reading/${entry.id}`, { method: "DELETE" }); }}>
          <Icon name="trash" size={16} />
        </button>
      )}
    </li>
  );
}
