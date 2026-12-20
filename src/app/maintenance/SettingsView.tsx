import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { maintenanceApi } from "./api";
import { fmtDate, itemName, todayIso } from "./format";
import { Icon } from "../ui/Icon";
import { Sheet } from "../ui/Sheet";
import { DEADLINE_TYPES, type Deadline, type DeadlineType, type ItemType } from "../../shared/maintenance";

function ItemTypeRow({ it, onSaved }: { it: ItemType; onSaved: () => void }) {
  const { t, i18n } = useTranslation("maintenance");
  const { t: tu } = useTranslation("ui");
  const [km, setKm] = useState(it.interval_km?.toString() ?? "");
  const [months, setMonths] = useState(it.interval_months?.toString() ?? "");
  const [planned, setPlanned] = useState(it.planned_date ?? "");
  const [active, setActive] = useState(!!it.active);
  const [state, setState] = useState<"idle" | "saved" | "error">("idle");

  const parts = [
    it.interval_km ? `${it.interval_km.toLocaleString(i18n.language)} km` : null,
    it.interval_months ? tu("care.months", { count: it.interval_months }) : null,
  ].filter(Boolean).join(" / ");
  const summary = !it.active ? tu("care.paused") : parts ? tu("care.every", { what: parts }) : tu("care.noInterval");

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
    <li>
      <details className="expand">
        <summary>
          <div className="row-main">
            <strong>{itemName(it, t)}</strong>
            <span className={`muted small ${!parts && it.active ? "warn" : ""}`}>{summary}</span>
          </div>
          <Icon name="chevron" size={18} />
        </summary>
        <form className="form" onSubmit={(e) => void save(e)} onChange={() => setState("idle")}>
          <div className="field-pair">
            <label className="field"><span>{t("intervalKm")}</span><input type="number" inputMode="numeric" min={1} value={km} onChange={(e) => setKm(e.target.value)} /></label>
            <label className="field"><span>{t("intervalMonths")}</span><input type="number" inputMode="numeric" min={1} value={months} onChange={(e) => setMonths(e.target.value)} /></label>
          </div>
          {it.status_at_start === "planned" && (
            <label className="field"><span>{t("plannedDate")}</span><input type="date" value={planned} onChange={(e) => setPlanned(e.target.value)} /></label>
          )}
          <label className="check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />{t("active")}</label>
          <div className="inline">
            <button className="btn" type="submit">{t("save")}</button>
            {state === "saved" && <span role="status" className="ok-text"><Icon name="check" size={16} /> {t("saved")}</span>}
            {state === "error" && <span role="alert" className="error">{t("error")}</span>}
          </div>
        </form>
      </details>
    </li>
  );
}

export function SettingsView() {
  const { t, i18n } = useTranslation("maintenance");
  const { t: tu } = useTranslation("ui");
  const lang = i18n.language;
  const [types, setTypes] = useState<ItemType[] | null>(null);
  const [deadlines, setDeadlines] = useState<Deadline[]>([]);
  const [error, setError] = useState(false);
  const [sheet, setSheet] = useState(false);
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

  const openDeadline = (d: Deadline | null) => {
    setDId(d?.id ?? null);
    setDType(d?.type ?? "insurance");
    setDLabel(d?.label ?? "");
    setDDate(d?.due_date ?? todayIso());
    setSheet(true);
  };
  const saveDeadline = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await maintenanceApi.saveDeadline(dId, { type: dType, label: dLabel.trim() || null, due_date: dDate });
      setSheet(false);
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

  if (error && !types) return <div className="center-state"><p role="alert">{t("error")}</p><button className="btn" onClick={load}>{t("retry")}</button></div>;
  if (!types) return <div className="skel" style={{ height: "16rem" }} aria-busy="true" />;

  return (
    <>
      <section className="block">
        <div className="block-head">
          <h2>{tu("care.paperwork")}</h2>
          <button className="text-btn" onClick={() => openDeadline(null)}><Icon name="plus" size={16} /> {tu("care.addDeadline")}</button>
        </div>
        {deadlines.length === 0 ? <p className="muted">{tu("care.noDeadlines")}</p> : (
          <ul className="list">
            {deadlines.map((d) => (
              <li key={d.id} className="row">
                <span className={`dot st-${d.status}`} aria-hidden="true" />
                <button className="row-main row-btn" onClick={() => openDeadline(d)}>
                  <strong>{t(`deadlineType.${d.type}`)}{d.label ? ` · ${d.label}` : ""}</strong>
                  <span className="muted">{fmtDate(d.due_date, lang)} · {d.days_left < 0 ? t("daysAgo", { count: -d.days_left }) : t("daysLeft", { count: d.days_left })}</span>
                </button>
                {d.status !== "ok" && <span className={`badge st-${d.status}`}>{t(`status.${d.status}`)}</span>}
                <button className="icon-btn subtle" aria-label={t("delete")}
                  onClick={() => { if (window.confirm(t("confirmDelete"))) void maintenanceApi.deleteDeadline(d.id).then(load, () => setError(true)); }}>
                  <Icon name="trash" size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="block">
        <h2>{tu("care.intervals")}</h2>
        <p className="muted small">{t("intervalsHelp")}</p>
        <ul className="list">
          {types.map((it) => <ItemTypeRow key={`${it.id}-${it.interval_km}-${it.interval_months}-${it.active}`} it={it} onSaved={load} />)}
        </ul>
        <form className="add-row" onSubmit={(e) => void addCustom(e)}>
          <input aria-label={t("customItem")} placeholder={t("customItem")} required maxLength={80} value={custom} onChange={(e) => setCustom(e.target.value)} />
          <button className="btn btn-soft" type="submit"><Icon name="plus" size={18} /> {t("addItem")}</button>
        </form>
        {error && <p role="alert" className="error">{t("error")}</p>}
      </section>

      <Sheet open={sheet} onClose={() => setSheet(false)} title={dId === null ? tu("care.addDeadline") : tu("care.editDeadline")}>
        <form className="form" onSubmit={(e) => void saveDeadline(e)}>
          <label className="field"><span>{t("deadlineTypeLabel")}</span>
            <select value={dType} onChange={(e) => setDType(e.target.value as DeadlineType)}>
              {DEADLINE_TYPES.map((x) => <option key={x} value={x}>{t(`deadlineType.${x}`)}</option>)}
            </select>
          </label>
          <label className="field"><span>{t("dueDate")}</span><input required type="date" value={dDate} onChange={(e) => setDDate(e.target.value)} /></label>
          <label className="field"><span>{t("deadlineLabel")}</span><input value={dLabel} onChange={(e) => setDLabel(e.target.value)} /></label>
          <button className="btn btn-block" type="submit">{dId === null ? t("addDeadline") : t("save")}</button>
        </form>
      </Sheet>
    </>
  );
}
