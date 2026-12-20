import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { maintenanceApi } from "./api";
import { fmtDate, itemName, todayIso } from "./format";
import { DEADLINE_TYPES, type Deadline, type DeadlineType, type ItemType } from "../../shared/maintenance";

function ItemTypeRow({ it, onSaved }: { it: ItemType; onSaved: () => void }) {
  const { t } = useTranslation("maintenance");
  const [km, setKm] = useState(it.interval_km?.toString() ?? "");
  const [months, setMonths] = useState(it.interval_months?.toString() ?? "");
  const [planned, setPlanned] = useState(it.planned_date ?? "");
  const [active, setActive] = useState(!!it.active);
  const [state, setState] = useState<"idle" | "saved" | "error">("idle");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await maintenanceApi.saveItemType(it.id, {
        name: it.name, interval_km: km ? Number(km) : null, interval_months: months ? Number(months) : null,
        status_at_start: it.status_at_start, planned_date: planned || null, active,
      });
      setState("saved");
      onSaved();
    } catch { setState("error"); }
  };
  return (
    <li className="card">
      <form onSubmit={(e) => void save(e)}>
        <strong>{itemName(it, t)}</strong>
        <div className="inline">
          <label>{t("intervalKm")}<input type="number" inputMode="numeric" min={1} value={km} onChange={(e) => { setKm(e.target.value); setState("idle"); }} /></label>
          <label>{t("intervalMonths")}<input type="number" inputMode="numeric" min={1} value={months} onChange={(e) => { setMonths(e.target.value); setState("idle"); }} /></label>
        </div>
        {it.status_at_start === "planned" && (
          <label>{t("plannedDate")}<input type="date" value={planned} onChange={(e) => { setPlanned(e.target.value); setState("idle"); }} /></label>
        )}
        <label className="check"><input type="checkbox" checked={active} onChange={(e) => { setActive(e.target.checked); setState("idle"); }} />{t("active")}</label>
        <div className="inline">
          <button type="submit">{t("save")}</button>
          {state === "saved" && <span role="status">{t("saved")}</span>}
          {state === "error" && <span role="alert">{t("error")}</span>}
        </div>
      </form>
    </li>
  );
}

export function SettingsView() {
  const { t, i18n } = useTranslation("maintenance");
  const lang = i18n.language;
  const [types, setTypes] = useState<ItemType[] | null>(null);
  const [deadlines, setDeadlines] = useState<Deadline[]>([]);
  const [error, setError] = useState(false);
  const [dType, setDType] = useState<DeadlineType>("insurance");
  const [dLabel, setDLabel] = useState("");
  const [dDate, setDDate] = useState(todayIso());
  const [dId, setDId] = useState<number | null>(null);
  const [custom, setCustom] = useState("");

  const load = useCallback(() => {
    Promise.all([maintenanceApi.itemTypes(), maintenanceApi.deadlines()]).then(
      ([ty, d]) => { setTypes(ty); setDeadlines(d); setError(false); },
      () => setError(true),
    );
  }, []);
  useEffect(load, [load]);

  const saveDeadline = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await maintenanceApi.saveDeadline(dId, { type: dType, label: dLabel.trim() || null, due_date: dDate });
      setDId(null); setDLabel("");
      load();
    } catch { setError(true); }
  };
  const addCustom = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await maintenanceApi.saveItemType(null, { name: custom, interval_km: null, interval_months: null, status_at_start: "check_soon", planned_date: null, active: true });
      setCustom("");
      load();
    } catch { setError(true); }
  };

  if (error && !types) return <div><p role="alert">{t("error")}</p><button onClick={load}>{t("retry")}</button></div>;
  if (!types) return <p>{t("loading")}</p>;

  return (
    <div>
      <h3>{t("deadlinesTitle")}</h3>
      <ul className="cards">
        {deadlines.map((d) => (
          <li key={d.id} className={`card st-${d.status}`}>
            <strong>{t(`deadlineType.${d.type}`)}{d.label ? ` – ${d.label}` : ""}</strong>
            <span className={`badge st-${d.status}`}>{t(`status.${d.status}`)}</span>
            <div className="muted">{fmtDate(d.due_date, lang)} · {d.days_left < 0 ? t("daysAgo", { count: -d.days_left }) : t("daysLeft", { count: d.days_left })}</div>
            <div className="inline">
              <button className="secondary" onClick={() => { setDId(d.id); setDType(d.type); setDLabel(d.label ?? ""); setDDate(d.due_date); }}>{t("edit")}</button>
              <button className="secondary" onClick={() => { if (window.confirm(t("confirmDelete"))) void maintenanceApi.deleteDeadline(d.id).then(load, () => setError(true)); }}>{t("delete")}</button>
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => void saveDeadline(e)}>
        <label>{t("deadlineTypeLabel")}
          <select value={dType} onChange={(e) => setDType(e.target.value as DeadlineType)}>
            {DEADLINE_TYPES.map((x) => <option key={x} value={x}>{t(`deadlineType.${x}`)}</option>)}
          </select>
        </label>
        <label>{t("deadlineLabel")}<input value={dLabel} onChange={(e) => setDLabel(e.target.value)} /></label>
        <label>{t("dueDate")}<input required type="date" value={dDate} onChange={(e) => setDDate(e.target.value)} /></label>
        <button type="submit">{dId === null ? t("addDeadline") : t("save")}</button>
      </form>

      <h3>{t("intervalsTitle")}</h3>
      <p className="muted">{t("intervalsHelp")}</p>
      <ul className="cards">
        {types.map((it) => <ItemTypeRow key={`${it.id}-${it.interval_km}-${it.interval_months}-${it.active}`} it={it} onSaved={load} />)}
      </ul>
      <form className="inline" onSubmit={(e) => void addCustom(e)}>
        <label>{t("customItem")}<input required maxLength={80} value={custom} onChange={(e) => setCustom(e.target.value)} /></label>
        <button type="submit">{t("addItem")}</button>
      </form>
      {error && <p role="alert">{t("error")}</p>}
    </div>
  );
}
