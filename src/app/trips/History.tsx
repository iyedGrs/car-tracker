import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TripHistory } from "../../shared/trip-types";
import { tripsApi } from "./api";

/** Where the fuel went: by destination and by time of day. */
export function History() {
  const { t, i18n } = useTranslation("trips");
  const [data, setData] = useState<TripHistory | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { tripsApi.history().then(setData, () => setFailed(true)); }, []);

  if (failed) return <p className="error" role="alert">{t("error")}</p>;
  if (!data) return <div className="skel" style={{ height: "12rem" }} aria-busy="true" />;
  if (!data.by_place.length) return <div className="empty"><p>{t("noHistory")}</p></div>;

  const n = (v: number, d = 1) => v.toLocaleString(i18n.language, { maximumFractionDigits: d });
  const bars = (rows: { key: string; name: string; km: number; delay_min: number; fuel_l: number }[]) => {
    const max = Math.max(...rows.map((r) => r.fuel_l), 0.01);
    return (
      <ul className="bars">
        {rows.map((r) => (
          <li key={r.key}>
            <div className="bar-label"><span>{r.name}</span><strong>{n(r.fuel_l, 2)} L</strong></div>
            <div className="bar"><span style={{ width: `${(r.fuel_l / max) * 100}%` }} /></div>
            <span className="muted small">{n(r.km)} km · {t("traffic", { n: r.delay_min })}</span>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <>
      <p className="eyebrow">{t("last30", { days: data.days })}</p>
      <div className="tiles">
        <div className="tile"><span className="tile-label">{t("km")}</span><strong>{n(data.km)}</strong></div>
        <div className="tile"><span className="tile-label">{t("fuelUsed")}</span><strong>{n(data.fuel_l, 2)} L</strong></div>
        <div className="tile"><span className="tile-label">{t("inTraffic")}</span><strong>{t("min", { n: data.delay_min })}</strong></div>
        <div className="tile">
          <span className="tile-label">{t("unloggedRow")}</span>
          <strong>{n(Math.max(data.unlogged_km, 0))} km</strong>
          <span className="tile-sub">{n(data.unlogged_l, 2)} L</span>
        </div>
      </div>
      <section className="block"><h2>{t("byPlace")}</h2>{bars(data.by_place.map((p) => ({ key: p.name, ...p })))}</section>
      <section className="block"><h2>{t("byTime")}</h2>{bars(data.by_time.map((s) => ({ key: s.slot, name: t(s.slot), ...s })))}</section>
      <p className="muted small">{t("estimateNote")}</p>
    </>
  );
}
