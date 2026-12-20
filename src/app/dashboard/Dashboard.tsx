import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import en from "../i18n/dashboard.en.json";
import fr from "../i18n/dashboard.fr.json";
import { fmtDt, fmtKm } from "../maintenance/format";
import type { DashboardData, DueItem } from "../../shared/dashboard";
import "./dashboard.css";

// Own translation namespace, like the maintenance tab.
i18n.addResourceBundle("en", "dashboard", en, true, true);
i18n.addResourceBundle("fr", "dashboard", fr, true, true);

async function loadDashboard(): Promise<DashboardData> {
  const res = await fetch("/api/dashboard");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as DashboardData;
}

export function Dashboard() {
  const { t, i18n: i } = useTranslation("dashboard");
  const lang = i.language;
  const [data, setData] = useState<DashboardData | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    loadDashboard().then(setData, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) return <section><p role="alert">{t("error")}</p><button onClick={load}>{t("retry")}</button></section>;
  if (!data) return <section><p>{t("loading")}</p></section>;

  const nameOf = (id: number) => data.users.find((u) => u.id === id)?.name ?? "?";
  const dueName = (d: DueItem) =>
    d.kind === "service"
      ? d.key ? t(`maintenance:items.${d.key}`) : (d.name ?? "?")
      : [t(`maintenance:deadlineType.${d.key}`), d.name].filter(Boolean).join(" · ");
  const dueWhen = (d: DueItem) => {
    const parts: string[] = [];
    if (d.days_left !== null) {
      parts.push(d.days_left < 0 ? t("lateBy", { days: -d.days_left }) : d.days_left === 0 ? t("dueToday") : t("dueIn", { days: d.days_left }));
    }
    if (d.km_left !== null) parts.push(d.km_left <= 0 ? t("kmLate", { km: fmtKm(-d.km_left, lang) }) : t("kmLeft", { km: fmtKm(d.km_left, lang) }));
    return parts.join(" · ");
  };
  const month = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(lang, { timeZone: "UTC", month: "long", year: "numeric" });
  const l100 = (v: number | null) => (v === null ? "—" : v.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

  return (
    <section className="dash">
      <h2>{t("title")}</h2>

      <h3>{t("dueSoon")}</h3>
      {data.due_soon.length === 0 ? (
        <p className="muted">{t("nothingDue")}</p>
      ) : (
        <ul className="cards">
          {data.due_soon.map((d, i2) => (
            <li key={`${d.kind}-${d.key}-${d.name}-${i2}`} className={`card st-${d.status}`}>
              <strong>{dueName(d)}</strong>
              <span className={`badge st-${d.status}`}>{t(`maintenance:status.${d.status}`)}</span>
              <div className="muted">{dueWhen(d)}</div>
            </li>
          ))}
        </ul>
      )}

      <div className="tiles">
        <div>
          <span className="muted">{t("latestConsumption")}</span>
          <strong>{l100(data.last_l_per_100km)}</strong>
          <span className="muted">{data.last_l_per_100km === null ? t("needTwoFills") : t("consumptionUnit")}</span>
        </div>
        <div>
          <span className="muted">{t("fuelThisMonth")}</span>
          <strong>{fmtDt(data.fuel_this_month, lang)}</strong>
          <span className="muted">{month(data.month)}</span>
        </div>
        <div>
          <span className="muted">{t("totalCost")}</span>
          <strong>{fmtDt(data.total_cost, lang)}</strong>
          <span className="muted">{t("totalDetail", { fuel: fmtDt(data.fuel_cost, lang), services: fmtDt(data.service_cost, lang) })}</span>
        </div>
        <div>
          <span className="muted">{t("costPerKm")}</span>
          <strong>{data.cost_per_km === null ? "—" : t("perKm", { value: data.cost_per_km.toLocaleString(lang, { minimumFractionDigits: 3, maximumFractionDigits: 3 }) })}</strong>
          <span className="muted">{data.cost_per_km === null ? t("noKm") : fmtKm(data.current_km, lang)}</span>
        </div>
      </div>

      <h3>{t("split")}</h3>
      {data.split.length === 0 ? (
        <p className="muted">{t("splitEmpty")}</p>
      ) : (
        <table className="split">
          <thead>
            <tr>
              <th />
              {data.users.map((u) => <th key={u.id} scope="col">{u.name}</th>)}
              <th scope="col">{t("total")}</th>
            </tr>
          </thead>
          <tbody>
            {data.split.map((m) => (
              <tr key={m.month}>
                <th scope="row">{month(m.month)}</th>
                {data.users.map((u) => <td key={u.id}>{fmtDt(m.by_person.find((p) => p.user_id === u.id)?.amount ?? 0, lang)}</td>)}
                <td><strong>{fmtDt(m.total, lang)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p><a className="button-link" href="/api/export" download>{t("export")}</a></p>
    </section>
  );
}
