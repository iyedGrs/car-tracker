import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { maintenanceApi } from "./api";
import { fmtDate, fmtKm, itemName, todayIso } from "./format";
import type { ItemType, RemindersResponse } from "../../shared/maintenance";

export function RemindersView() {
  const { t, i18n } = useTranslation("maintenance");
  const lang = i18n.language;
  const [data, setData] = useState<RemindersResponse | null>(null);
  const [types, setTypes] = useState<ItemType[]>([]);
  const [failed, setFailed] = useState(false);
  const [km, setKm] = useState("");

  const load = useCallback(() => {
    setFailed(false);
    Promise.all([maintenanceApi.reminders(), maintenanceApi.itemTypes()]).then(
      ([r, ty]) => { setData(r); setTypes(ty); },
      () => setFailed(true),
    );
  }, []);
  useEffect(load, [load]);

  const addReading = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await maintenanceApi.addReading(todayIso(), Number(km));
      setKm("");
      load();
    } catch { setFailed(true); }
  };

  if (failed) return <div><p role="alert">{t("error")}</p><button onClick={load}>{t("retry")}</button></div>;
  if (!data) return <p>{t("loading")}</p>;

  const order = { overdue: 0, due_soon: 1, unknown: 2, ok: 3 } as const;
  const rows = data.reminders
    .map((r) => ({ r, type: types.find((x) => x.id === r.item_type_id) }))
    .filter((x): x is { r: typeof x.r; type: ItemType } => !!x.type)
    .sort((a, b) => order[a.r.status] - order[b.r.status]);

  return (
    <div className="maint">
      <p className="muted">
        {t("currentKm", { km: fmtKm(data.current_km, lang) })}
        {data.km_per_week !== null && <> · {t("kmPerWeek", { km: data.km_per_week })}</>}
      </p>
      <form className="inline" onSubmit={(e) => void addReading(e)}>
        <label>{t("newReading")}
          <input required type="number" inputMode="numeric" min={data.current_km} value={km} onChange={(e) => setKm(e.target.value)} />
        </label>
        <button type="submit">{t("save")}</button>
      </form>

      <h3>{t("remindersTitle")}</h3>
      <ul className="cards">
        {rows.map(({ r, type }) => (
          <li key={r.item_type_id} className={`card st-${r.status}`}>
            <strong>{itemName(type, t)}</strong>
            <span className={`badge st-${r.status}`}>{t(`status.${r.status}`)}</span>
            <div className="muted">
              {r.status === "unknown" ? t(`unknown.${r.unknown_reason === "planned" && !type.planned_date ? "planned_nodate" : (r.unknown_reason ?? "check_soon")}`, { date: type.planned_date ? fmtDate(type.planned_date, lang) : "" }) : null}
              {r.last_date && <div>{t("lastDone", { date: fmtDate(r.last_date, lang), km: fmtKm(r.last_km ?? 0, lang) })}</div>}
              {r.due_km !== null && r.km_left !== null && (
                <div>{r.km_left <= 0 ? t("overdueKm", { km: fmtKm(-r.km_left, lang) }) : t("dueAtKm", { due: fmtKm(r.due_km, lang), left: fmtKm(r.km_left, lang) })}</div>
              )}
              {r.estimated_date && r.km_left !== null && r.km_left > 0 && <div>{t("estimated", { date: fmtDate(r.estimated_date, lang) })}</div>}
              {r.due_date && <div>{t("dueOn", { date: fmtDate(r.due_date, lang) })}</div>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
