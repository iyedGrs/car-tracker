import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { maintenanceApi } from "./api";
import { fmtDate, fmtKm, itemName } from "./format";
import { KmSheet } from "./KmSheet";
import { Icon } from "../ui/Icon";
import type { ItemType, Reminder, RemindersResponse } from "../../shared/maintenance";

export function RemindersView() {
  const { t, i18n } = useTranslation("maintenance");
  const { t: tu } = useTranslation("ui");
  const lang = i18n.language;
  const [data, setData] = useState<RemindersResponse | null>(null);
  const [types, setTypes] = useState<ItemType[]>([]);
  const [failed, setFailed] = useState(false);
  const [kmOpen, setKmOpen] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    Promise.all([maintenanceApi.reminders(), maintenanceApi.itemTypes()]).then(
      ([r, ty]) => { setData(r); setTypes(ty); },
      () => setFailed(true),
    );
  }, []);
  useEffect(load, [load]);

  if (failed) return <div className="center-state"><p role="alert">{t("error")}</p><button className="btn" onClick={load}>{t("retry")}</button></div>;
  if (!data) return <div className="skel" style={{ height: "16rem" }} aria-busy="true" />;

  const order = { overdue: 0, due_soon: 1, unknown: 2, ok: 3 } as const;
  const rows = data.reminders
    .map((r) => ({ r, type: types.find((x) => x.id === r.item_type_id) }))
    .filter((x): x is { r: Reminder; type: ItemType } => !!x.type)
    .sort((a, b) => order[a.r.status] - order[b.r.status]);
  const attention = rows.filter((x) => x.r.status === "overdue" || x.r.status === "due_soon");
  const unknown = rows.filter((x) => x.r.status === "unknown");
  const fine = rows.filter((x) => x.r.status === "ok");

  const detail = (r: Reminder, type: ItemType) => {
    if (r.status === "unknown") {
      const key = r.unknown_reason === "planned" && !type.planned_date ? "planned_nodate" : (r.unknown_reason ?? "check_soon");
      return t(`unknown.${key}`, { date: type.planned_date ? fmtDate(type.planned_date, lang) : "" });
    }
    if (r.km_left !== null && r.due_km !== null) {
      return r.km_left <= 0 ? t("overdueKm", { km: fmtKm(-r.km_left, lang) }) : t("dueAtKm", { due: fmtKm(r.due_km, lang), left: fmtKm(r.km_left, lang) });
    }
    return r.due_date ? t("dueOn", { date: fmtDate(r.due_date, lang) }) : "";
  };
  const extra = (r: Reminder) => [
    r.estimated_date && r.km_left !== null && r.km_left > 0 ? t("estimated", { date: fmtDate(r.estimated_date, lang) }) : null,
    r.last_date ? t("lastDone", { date: fmtDate(r.last_date, lang), km: fmtKm(r.last_km ?? 0, lang) }) : null,
  ].filter(Boolean).join(" · ");

  const item = ({ r, type }: { r: Reminder; type: ItemType }) => (
    <li key={r.item_type_id} className="row">
      <span className={`dot st-${r.status}`} aria-hidden="true" />
      <div className="row-main">
        <strong>{itemName(type, t)}</strong>
        <span className="muted">{detail(r, type)}</span>
        {extra(r) && <span className="muted small">{extra(r)}</span>}
      </div>
      {(r.status === "overdue" || r.status === "due_soon") && <span className={`badge st-${r.status}`}>{t(`status.${r.status}`)}</span>}
    </li>
  );

  return (
    <>
      <div className="km-bar">
        <div>
          <span className="tile-label">{tu("odometer")}</span>
          <strong>{data.current_km_estimated && "≈ "}{fmtKm(data.current_km, lang)}</strong>
          {data.km_per_week !== null && <span className="muted small">{t("kmPerWeek", { km: data.km_per_week })}</span>}
        </div>
        <button className="btn btn-soft" onClick={() => setKmOpen(true)}><Icon name="gauge" size={18} /> {tu("updateKm")}</button>
      </div>

      {attention.length === 0
        ? <div className="all-clear"><Icon name="check" /> {tu("allClear")}</div>
        : <ul className="list">{attention.map(item)}</ul>}

      {unknown.length > 0 && (
        <details className="disclosure">
          <summary>{tu("care.unknown", { count: unknown.length })}</summary>
          <ul className="list">{unknown.map(item)}</ul>
        </details>
      )}

      {fine.length > 0 && (
        <details className="disclosure">
          <summary>{tu("care.allGood", { count: fine.length })}</summary>
          <ul className="list">{fine.map(item)}</ul>
        </details>
      )}

      <KmSheet open={kmOpen} onClose={() => setKmOpen(false)} currentKm={data.current_km} realKm={data.real_km} onSaved={load} />
    </>
  );
}
