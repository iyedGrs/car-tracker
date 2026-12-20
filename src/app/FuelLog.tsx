import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, type FuelData } from "./api";

const nowLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export function FuelLog({ userId }: { userId: number }) {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<FuelData | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "invalid">("idle");
  const [busy, setBusy] = useState(false);
  const [filledAt, setFilledAt] = useState(nowLocal);
  const [odometer, setOdometer] = useState("");
  const [amount, setAmount] = useState("");
  const [full, setFull] = useState(true);
  const [station, setStation] = useState("");
  const [liters, setLiters] = useState("");
  const [paidBy, setPaidBy] = useState<number>(userId);

  const load = useCallback(() => {
    api.fuel().then((d) => { setData(d); setFailed(false); }, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) return <p role="alert">{t("app.error")}</p>;
  if (!data) return <p>{t("app.loading")}</p>;

  const nameOf = (id: number) => data.users.find((u) => u.id === id)?.name ?? "?";
  const num = (n: number, d = 2) => n.toLocaleString(i18n.language, { minimumFractionDigits: d, maximumFractionDigits: d });
  const { stats } = data;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await api.addFuel({
        filled_at: filledAt,
        odometer_km: Number(odometer),
        amount_dt: Number(amount.replace(",", ".")),
        full_tank: full,
        station: station.trim() || null,
        liters: liters ? Number(liters.replace(",", ".")) : null,
        paid_by: paidBy,
      });
      setStatus("saved");
      setOdometer(""); setAmount(""); setStation(""); setLiters(""); setFull(true); setFilledAt(nowLocal());
      load();
    } catch {
      setStatus("invalid");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    if (!window.confirm(t("fuel.confirmDelete"))) return;
    await api.deleteFuel(id).catch(() => setFailed(true));
    load();
  };

  const trend = stats.trend_vs_baseline_pct;
  const trendText = trend === null ? null
    : Math.abs(trend) < 0.1 ? t("fuel.stats.same")
    : trend < 0 ? t("fuel.stats.better", { pct: num(-trend, 1) })
    : t("fuel.stats.worse", { pct: num(trend, 1) });

  return (
    <section>
      <h2>{t("fuel.title")}</h2>

      <form onSubmit={(e) => void submit(e)} onChange={() => setStatus("idle")}>
        <h3>{t("fuel.add")}</h3>
        {data.current_price !== null && <p className="muted">{t("fuel.price", { price: num(data.current_price, 3) })}</p>}
        <label>{t("fuel.date")}
          <input type="datetime-local" required value={filledAt} onChange={(e) => setFilledAt(e.target.value)} />
        </label>
        <label>{t("fuel.odometer")}
          <input type="number" inputMode="numeric" min={0} step={1} required value={odometer} onChange={(e) => setOdometer(e.target.value)} />
        </label>
        <label>{t("fuel.amount")}
          <input type="number" inputMode="decimal" min={0} step="0.001" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
          {t("fuel.fullTank")}
        </label>
        <label>{t("fuel.station")}
          <input maxLength={60} value={station} onChange={(e) => setStation(e.target.value)} />
        </label>
        <label>{t("fuel.liters")}
          <input type="number" inputMode="decimal" min={0} step="0.01" value={liters} onChange={(e) => setLiters(e.target.value)} />
        </label>
        <label>{t("fuel.paidBy")}
          <select value={paidBy} onChange={(e) => setPaidBy(Number(e.target.value))}>
            {data.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <button type="submit" disabled={busy}>{t("fuel.save")}</button>
        {status === "saved" && <p role="status">{t("fuel.saved")}</p>}
        {status === "invalid" && <p role="alert">{t("fuel.invalid")}</p>}
      </form>

      <h3>{t("fuel.stats.title")}</h3>
      {stats.avg_l_per_100km === null ? (
        <p className="muted">{t("fuel.stats.needTwo")}</p>
      ) : (
        <div className="fuel-stats">
          <div><strong>{num(stats.avg_l_per_100km)}</strong>{t("fuel.stats.avg")} ({t("fuel.stats.unit")})</div>
          <div><strong>{stats.last_l_per_100km === null ? "–" : num(stats.last_l_per_100km)}</strong>{t("fuel.stats.last")}</div>
          <div><strong>{stats.dt_per_km === null ? "–" : num(stats.dt_per_km, 3)}</strong>{t("fuel.stats.costKm")} (DT)</div>
        </div>
      )}
      <p className="muted">
        {t("fuel.stats.baseline", { value: num(stats.baseline_l_per_100km, 1) })}
        {trendText && ` · ${trendText}`}
      </p>

      {stats.monthly.length > 0 && (
        <>
          <h3>{t("fuel.monthly")}</h3>
          <ul className="fuel-list">
            {stats.monthly.map((m) => (
              <li key={m.month}><span>{m.month}</span><strong>{num(m.amount_dt, 3)} DT</strong></li>
            ))}
          </ul>
        </>
      )}

      <h3>{t("fuel.history")}</h3>
      {data.fills.length === 0 ? <p className="muted">{t("fuel.empty")}</p> : (
        <ul className="fuel-list">
          {data.fills.map((f) => (
            <li key={f.id}>
              <span>
                {new Date(f.filled_at).toLocaleDateString(i18n.language)} · {num(f.odometer_km, 0)} km
                {!f.full_tank && ` (${t("fuel.partial")})`}
                <br />
                <span className="muted">
                  {t("fuel.lPerFill", { liters: num(f.liters) })}{!f.liters_exact && ` (${t("fuel.estimated")})`}
                  {f.station && ` · ${f.station}`} · {t("fuel.paidBy")} {nameOf(f.paid_by)}
                  {f.added_by !== f.paid_by && ` · ${t("fuel.addedBy", { name: nameOf(f.added_by) })}`}
                </span>
              </span>
              <span>
                <strong>{num(f.amount_dt, 3)} DT</strong><br />
                <button type="button" className="link" onClick={() => void remove(f.id)}>{t("fuel.delete")}</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
