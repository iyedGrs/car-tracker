import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, type FuelData } from "./api";
import { useCurrentKm } from "./odometer";
import { Icon } from "./ui/Icon";
import { TankGauge } from "./ui/TankGauge";
import { Choice, Sheet } from "./ui/Sheet";
import { useNav } from "./ui/nav";
import { estimateTank } from "../shared/tank";
import type { FuelFill } from "../shared/types";

const nowLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export function FuelLog({ userId }: { userId: number }) {
  const { t, i18n } = useTranslation();
  const { t: tu } = useTranslation("ui");
  const nav = useNav();
  const lang = i18n.language;
  const [data, setData] = useState<FuelData | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState(false);

  const load = useCallback(() => {
    api.fuel().then((d) => { setData(d); setFailed(false); }, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  // Opened from the Home quick action.
  useEffect(() => {
    if (nav.intent === "add-fuel") { setAdding(true); nav.clearIntent(); }
  }, [nav]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(false), 2500);
    return () => clearTimeout(id);
  }, [toast]);

  if (failed) return <div className="center-state"><p role="alert">{t("app.error")}</p><button className="btn" onClick={load}>{t("app.retry")}</button></div>;
  if (!data) return <div aria-busy="true"><div className="skel" style={{ height: "2.5rem", width: "50%", marginBottom: "1rem" }} /><div className="skel" style={{ height: "8rem", marginBottom: "1rem" }} /><div className="skel" style={{ height: "14rem" }} /></div>;

  const nameOf = (id: number) => data.users.find((u) => u.id === id)?.name ?? "?";
  const num = (n: number, d = 2) => n.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d });
  const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(lang, { timeZone: "UTC", month: "long", year: "numeric" });
  const { stats } = data;
  const trend = stats.trend_vs_baseline_pct;

  const remove = async (id: number) => {
    if (!window.confirm(t("fuel.confirmDelete"))) return;
    await api.deleteFuel(id).catch(() => setFailed(true));
    load();
  };

  // History grouped by month, newest first, with the month total from the stats.
  const groups = new Map<string, FuelFill[]>();
  for (const f of data.fills) {
    const m = f.filled_at.slice(0, 7);
    groups.set(m, [...(groups.get(m) ?? []), f]);
  }

  return (
    <>
      <header className="page-head">
        <h1>{t("fuel.title")}</h1>
        {data.current_price !== null && <p className="eyebrow">{t("fuel.price", { price: num(data.current_price, 3) })}</p>}
      </header>

      <section className="stat-card">
        {stats.avg_l_per_100km === null ? (
          <p className="muted">{t("fuel.stats.needTwo")}</p>
        ) : (
          <>
            <div className="stat-main">
              <span className="tile-label">{t("fuel.stats.avg")}</span>
              <strong>{num(stats.avg_l_per_100km, 1)} <small>{t("fuel.stats.unit")}</small></strong>
              {trend !== null && (
                <span className={`pill ${Math.abs(trend) < 0.1 ? "" : trend < 0 ? "good" : "bad"}`}>
                  {Math.abs(trend) < 0.1 ? t("fuel.stats.same") : `${trend < 0 ? "↓" : "↑"} ${num(Math.abs(trend), 1)} % ${tu("fuel.trend")}`}
                </span>
              )}
            </div>
            <div className="stat-side">
              <div><span className="tile-label">{t("fuel.stats.last")}</span><strong>{stats.last_l_per_100km === null ? "–" : num(stats.last_l_per_100km, 1)}</strong></div>
              <div><span className="tile-label">{t("fuel.stats.costKm")}</span><strong>{stats.dt_per_km === null ? "–" : `${num(stats.dt_per_km, 3)} DT`}</strong></div>
            </div>
          </>
        )}
      </section>

      <section className="block">
        <h2>{t("fuel.history")}</h2>
        {data.fills.length === 0 ? (
          <div className="empty"><Icon name="fuel" size={28} /><p>{tu("fuel.empty")}</p></div>
        ) : (
          [...groups.entries()].map(([m, fills]) => {
            const total = stats.monthly.find((x) => x.month === m)?.amount_dt ?? fills.reduce((s, f) => s + f.amount_dt, 0);
            return (
              <div key={m} className="group">
                <div className="group-head"><span>{monthName(m)}</span><span>{num(total, 3)} DT</span></div>
                <ul className="list">
                  {fills.map((f) => (
                    <li key={f.id} className="row">
                      <div className="row-main">
                        <strong>
                          {new Date(f.filled_at).toLocaleDateString(lang, { day: "numeric", month: "short" })} · {num(f.odometer_km, 0)} km
                          {!f.full_tank && <span className="tag">{t("fuel.partial")}</span>}
                        </strong>
                        <span className="muted">
                          {t("fuel.lPerFill", { liters: num(f.liters) })}{!f.liters_exact && ` (${t("fuel.estimated")})`}
                          {f.station && ` · ${f.station}`} · {nameOf(f.paid_by)}
                        </span>
                      </div>
                      <strong className="amount">{num(f.amount_dt, 3)}<small> DT</small></strong>
                      <button type="button" className="icon-btn subtle" aria-label={t("fuel.delete")} onClick={() => void remove(f.id)}><Icon name="trash" size={18} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </section>

      <button className="fab" onClick={() => setAdding(true)}><Icon name="plus" size={22} /><span>{tu("addFuel")}</span></button>

      <Sheet open={adding} onClose={() => setAdding(false)} title={t("fuel.add")}>
        <FuelForm data={data} userId={userId} onSaved={() => { setAdding(false); setToast(true); load(); }} />
      </Sheet>
      {toast && <div className="toast" role="status"><Icon name="check" size={18} /> {t("fuel.saved")}</div>}
    </>
  );
}

function FuelForm({ data, userId, onSaved }: { data: FuelData; userId: number; onSaved: () => void }) {
  const current = useCurrentKm();
  const { t, i18n } = useTranslation();
  const { t: tu } = useTranslation("ui");
  const lang = i18n.language;
  const [filledAt, setFilledAt] = useState(nowLocal);
  const [odometer, setOdometer] = useState("");
  const [amount, setAmount] = useState("");
  const [full, setFull] = useState(true);
  const [fullTouched, setFullTouched] = useState(false);
  const [range, setRange] = useState("");
  const [station, setStation] = useState("");
  const [liters, setLiters] = useState("");
  const [paidBy, setPaidBy] = useState<number>(userId);
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);

  const amountNum = Number(amount.replace(",", "."));
  const estimate = data.current_price && amountNum > 0 && !liters
    ? tu("fuel.estimate", { liters: (amountNum / data.current_price).toLocaleString(lang, { maximumFractionDigits: 1 }), price: data.current_price.toLocaleString(lang, { minimumFractionDigits: 3 }) })
    : null;

  // Tank check: remaining range before filling + liters added, against the 35 L tank.
  const litersNum = liters ? Number(liters.replace(",", ".")) : data.current_price && amountNum > 0 ? amountNum / data.current_price : 0;
  const rangeNum = range === "" ? NaN : Number(range.replace(",", "."));
  const est = Number.isFinite(rangeNum) && rangeNum >= 0 && litersNum > 0
    ? estimateTank(rangeNum, litersNum, data.stats.avg_l_per_100km) : null;
  const verdict = est?.verdict;
  useEffect(() => {
    if (verdict && !fullTouched) setFull(verdict === "full" || verdict === "over");
  }, [verdict, fullTouched]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setInvalid(false);
    try {
      await api.addFuel({
        filled_at: filledAt,
        odometer_km: Number(odometer),
        amount_dt: amountNum,
        full_tank: full,
        station: station.trim() || null,
        liters: liters ? Number(liters.replace(",", ".")) : null,
        paid_by: paidBy,
        ...(Number.isFinite(rangeNum) && rangeNum >= 0 ? { range_km: rangeNum } : {}),
      });
      onSaved();
    } catch {
      setInvalid(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={(e) => void submit(e)}>
      <div className="field-pair">
        <label className="field">
          <span>{t("fuel.amount")}</span>
          <input className="big-input" autoFocus type="number" inputMode="decimal" min={0} step="0.001" required placeholder="0.000"
            value={amount} onChange={(e) => setAmount(e.target.value)} />
          {estimate && <small>{estimate}</small>}
        </label>
        <label className="field">
          <span>{t("fuel.odometer")}</span>
          <input className="big-input" type="number" inputMode="numeric" min={0} step={1} required placeholder={current ? String(current.current_km) : "0"}
            value={odometer} onChange={(e) => setOdometer(e.target.value)} />
          {current && <small>{tu("odo.current", { km: `${current.estimated ? "≈ " : ""}${current.current_km.toLocaleString(lang)}` })}</small>}
        </label>
      </div>

      <label className="field">
        <span>{tu("tank.range")}</span>
        <input type="number" inputMode="numeric" min={0} step={1} placeholder="0" value={range} onChange={(e) => setRange(e.target.value)} />
        <small>{tu("tank.rangeHint")}</small>
      </label>
      {est && <TankGauge est={est} />}

      <div className="field">
        <span>{tu("fuel.tank")}</span>
        <Choice label={tu("fuel.tank")} value={full ? "full" : "partial"} onChange={(v) => { setFullTouched(true); setFull(v === "full"); }}
          options={[{ value: "full", label: tu("fuel.full") }, { value: "partial", label: tu("fuel.partial") }]} />
      </div>

      <div className="field">
        <span>{t("fuel.paidBy")}</span>
        <Choice label={t("fuel.paidBy")} value={paidBy} onChange={setPaidBy}
          options={data.users.map((u) => ({ value: u.id, label: u.name }))} />
      </div>

      <details className="disclosure">
        <summary>{tu("fuel.more")} <span className="muted">· {tu("fuel.moreHint")}</span></summary>
        <div className="form">
          <label className="field"><span>{t("fuel.date")}</span>
            <input type="datetime-local" required value={filledAt} onChange={(e) => setFilledAt(e.target.value)} />
          </label>
          <label className="field"><span>{t("fuel.station")}</span>
            <input maxLength={60} value={station} onChange={(e) => setStation(e.target.value)} />
          </label>
          <label className="field"><span>{t("fuel.liters")}</span>
            <input type="number" inputMode="decimal" min={0} step="0.01" value={liters} onChange={(e) => setLiters(e.target.value)} />
          </label>
        </div>
      </details>

      {invalid && <p role="alert" className="error">{t("fuel.invalid")}</p>}
      <button className="btn btn-block" type="submit" disabled={busy}>{t("fuel.save")}</button>
    </form>
  );
}
