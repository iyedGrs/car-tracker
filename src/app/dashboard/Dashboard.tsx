import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../api";
import { fmtDt, fmtKm } from "../maintenance/format";
import { KmSheet } from "../maintenance/KmSheet";
import { GuideSheet } from "../ui/Guide";
import { Icon } from "../ui/Icon";
import { useNav } from "../ui/nav";
import type { DashboardData, DueItem } from "../../shared/dashboard";
import type { Car } from "../../shared/types";

async function loadDashboard(): Promise<DashboardData> {
  const res = await fetch("/api/dashboard");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as DashboardData;
}

export function Dashboard() {
  const { t, i18n: i } = useTranslation("dashboard");
  const { t: tu } = useTranslation("ui");
  const nav = useNav();
  const lang = i.language;
  const [data, setData] = useState<DashboardData | null>(null);
  const [car, setCar] = useState<Car | null>(null);
  const [failed, setFailed] = useState(false);
  const [kmOpen, setKmOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    Promise.all([loadDashboard(), api.car()]).then(([d, c]) => { setData(d); setCar(c); }, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) return <div className="center-state"><p role="alert">{t("error")}</p><button className="btn" onClick={load}>{t("retry")}</button></div>;
  if (!data) return <HomeSkeleton />;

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

  const thisMonth = data.split.find((m) => m.month === data.month);
  const past = data.split.filter((m) => m.month !== data.month);
  const top = data.due_soon.slice(0, 3);

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{tu("hello", { name: nav.me.name })}</p>
        <h1>{car?.model ?? t("title")}{car?.plate && <span className="plate">{car.plate}</span>}</h1>
        <button type="button" className="btn btn-ghost" onClick={() => setGuideOpen(true)}><Icon name="help" size={16} /> {tu("more.guide")}</button>
      </header>
      <GuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} />

      <section className="hero">
        <div>
          <span className="hero-label"><Icon name="gauge" size={16} /> {tu("odometer")}</span>
          <strong className="hero-value">{data.current_km_estimated && "≈ "}{fmtKm(data.current_km, lang)}</strong>
        </div>
        <button className="btn btn-light" onClick={() => setKmOpen(true)}>{tu("updateKm")}</button>
      </section>

      <div className="quick">
        <button className="quick-btn" onClick={() => nav.go("fuel", "add-fuel")}>
          <span className="quick-ico fuel"><Icon name="fuel" /></span>{tu("addFuel")}
        </button>
        <button className="quick-btn" onClick={() => nav.go("care", "add-service")}>
          <span className="quick-ico care"><Icon name="wrench" /></span>{tu("logService")}
        </button>
      </div>

      <section className="block">
        <div className="block-head">
          <h2>{tu("needsAttention")}</h2>
          <button className="text-btn" onClick={() => nav.go("care")}>{tu("seeAll")} <Icon name="chevron" size={16} /></button>
        </div>
        {top.length === 0 ? (
          <div className="all-clear"><Icon name="check" /> {tu("allClear")}</div>
        ) : (
          <ul className="list">
            {top.map((d, k) => (
              <li key={`${d.kind}-${d.key}-${d.name}-${k}`} className="row">
                <span className={`dot st-${d.status}`} aria-hidden="true" />
                <div className="row-main">
                  <strong>{dueName(d)}</strong>
                  <span className="muted">{dueWhen(d)}</span>
                </div>
                <span className={`badge st-${d.status}`}>{t(`maintenance:status.${d.status}`)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="block">
        <h2>{tu("spending")}</h2>
        <div className="tiles">
          <div className="tile">
            <span className="tile-label">{t("fuelThisMonth")}</span>
            <strong>{fmtDt(data.fuel_this_month, lang)}</strong>
          </div>
          <div className="tile">
            <span className="tile-label">{t("latestConsumption")}</span>
            <strong>{l100(data.last_l_per_100km)} <small>{data.last_l_per_100km === null ? "" : t("consumptionUnit")}</small></strong>
            {data.last_l_per_100km === null && <span className="tile-sub">{t("needTwoFills")}</span>}
          </div>
          <div className="tile">
            <span className="tile-label">{t("costPerKm")}</span>
            <strong>{data.cost_per_km === null ? "—" : t("perKm", { value: data.cost_per_km.toLocaleString(lang, { minimumFractionDigits: 3, maximumFractionDigits: 3 }) })}</strong>
            {data.cost_per_km === null && <span className="tile-sub">{t("noKm")}</span>}
          </div>
          <div className="tile">
            <span className="tile-label">{t("totalCost")}</span>
            <strong>{fmtDt(data.total_cost, lang)}</strong>
            <span className="tile-sub">{t("totalDetail", { fuel: fmtDt(data.fuel_cost, lang), services: fmtDt(data.service_cost, lang) })}</span>
          </div>
        </div>
      </section>

      <section className="block">
        <h2>{tu("whoPaid")}</h2>
        {!thisMonth || thisMonth.total === 0 ? <p className="muted">{tu("nothingYet")}</p> : (
          <ul className="bars">
            {data.users.map((u) => {
              const amount = thisMonth.by_person.find((p) => p.user_id === u.id)?.amount ?? 0;
              return (
                <li key={u.id}>
                  <div className="bar-label"><span>{u.name}</span><strong>{fmtDt(amount, lang)}</strong></div>
                  <div className="bar"><span style={{ width: `${(amount / thisMonth.total) * 100}%` }} /></div>
                </li>
              );
            })}
          </ul>
        )}
        {past.length > 0 && (
          <details className="disclosure">
            <summary>{tu("pastMonths")}</summary>
            <table className="split">
              <thead>
                <tr><th />{data.users.map((u) => <th key={u.id} scope="col">{u.name}</th>)}<th scope="col">{t("total")}</th></tr>
              </thead>
              <tbody>
                {past.map((m) => (
                  <tr key={m.month}>
                    <th scope="row">{month(m.month)}</th>
                    {data.users.map((u) => <td key={u.id}>{fmtDt(m.by_person.find((p) => p.user_id === u.id)?.amount ?? 0, lang)}</td>)}
                    <td><strong>{fmtDt(m.total, lang)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </section>

      <KmSheet open={kmOpen} onClose={() => setKmOpen(false)} currentKm={data.current_km} realKm={data.real_km} onSaved={load} />
    </>
  );
}

function HomeSkeleton() {
  return (
    <div aria-busy="true">
      <div className="skel" style={{ height: "2.5rem", width: "60%", marginBottom: "1rem" }} />
      <div className="skel" style={{ height: "6.5rem", marginBottom: "1rem" }} />
      <div className="skel" style={{ height: "4rem", marginBottom: "1rem" }} />
      <div className="skel" style={{ height: "9rem" }} />
    </div>
  );
}
