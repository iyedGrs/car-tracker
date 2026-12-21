import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Place, TripDay, TripStop } from "../../shared/trip-types";
import { Icon } from "../ui/Icon";
import { Choice, Sheet } from "../ui/Sheet";
import { tripsApi } from "./api";
import { History } from "./History";
import { MapView } from "./MapView";
import { PlacePicker } from "./PlacePicker";

type Run = (action: () => Promise<unknown>) => Promise<void>;

/** Now for today, else one hour after the last stop, else 08:00. */
function nextTime(day: TripDay): string {
  const last = day.stops.at(-1)?.time;
  const now = new Date(Date.now() + 3_600_000).toISOString().slice(11, 16); // Tunisia
  if (last && (day.date !== day.today || last >= now)) {
    return `${String(Math.min(Number(last.slice(0, 2)) + 1, 23)).padStart(2, "0")}${last.slice(2)}`;
  }
  return day.date === day.today ? now : "08:00";
}

export function Trips() {
  const { t } = useTranslation("trips");
  const [view, setView] = useState<"plan" | "history">("plan");
  const [date, setDate] = useState<string | null>(null);
  const [day, setDay] = useState<TripDay | null>(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState<"stop" | "places" | "range" | null>(null);
  const latest = useRef(0);

  const load = useCallback(() => {
    const request = ++latest.current;
    return tripsApi.day(date).then(
      (d) => { if (request === latest.current) { setDay(d); setFailed(false); } },
      () => { if (request === latest.current) setFailed(true); },
    );
  }, [date]);
  useEffect(() => { void load(); }, [load]);

  /** Runs a change, then shows the recomputed day. */
  const run: Run = async (action) => {
    let ok = true;
    await action().catch(() => { ok = false; });
    await load();
    if (!ok) setFailed(true);
  };

  if (!day) {
    return failed
      ? <div className="center-state"><p role="alert">{t("error")}</p><button className="btn" onClick={() => void load()}>{t("retry")}</button></div>
      : <div aria-busy="true"><div className="skel" style={{ height: "6rem", marginBottom: "1rem" }} /><div className="skel" style={{ height: "14rem" }} /></div>;
  }

  const kept = day.stops.filter((s) => !s.cancelled);
  const pins = [
    ...(day.start_place ? [{ lat: day.start_place.lat, lon: day.start_place.lon, label: "●" }] : []),
    ...kept.map((s, i) => ({ lat: s.place.lat, lon: s.place.lon, label: String(i + 1) })),
  ];
  const lines = kept.flatMap((s) => (s.geometry ? [s.geometry] : []));

  return (
    <>
      <header className="page-head"><h1>{t("title")}</h1></header>
      <Choice label={t("title")} value={view} onChange={setView} options={[{ value: "plan", label: t("plan") }, { value: "history", label: t("history") }]} />

      {view === "history" ? <History /> : (
        <>
          <FuelCard day={day} onRange={() => setSheet("range")} />
          {failed && <p className="error" role="alert">{t("error")}</p>}

          <label className="field"><span>{day.date === day.today ? t("today") : t("date")}</span>
            <input type="date" value={day.date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>

          {day.places.length === 0 && day.stops.length === 0 ? (
            <div className="empty">
              <Icon name="route" size={28} /><p>{t("noPlaces")}</p>
              <button className="btn" onClick={() => setSheet("places")}>{t("addPlace")}</button>
            </div>
          ) : (
            <>
              <label className="field"><span>{t("startFrom")}</span>
                <select value={day.start_place?.id ?? ""} onChange={(e) => void run(() => tripsApi.setStart(day.date, Number(e.target.value)))}>
                  {!day.start_place && <option value="" disabled />}
                  {day.start_place && !day.places.some((p) => p.id === day.start_place!.id) && <option value={day.start_place.id}>{day.start_place.name}</option>}
                  {day.places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>

              {day.stops.length === 0
                ? <p className="muted">{t("noStops")}</p>
                : (
                  <ul className="list">
                    {day.stops.map((s, i) => <StopRow key={`${s.id}-${s.time}`} stop={s} prev={day.stops[i - 1]} next={day.stops[i + 1]} run={run} />)}
                  </ul>
                )}

              <button className="btn btn-block" onClick={() => setSheet("stop")}><Icon name="plus" size={18} /> {t("addStop")}</button>
              <button className="text-btn" onClick={() => setSheet("places")}>{t("places")}</button>
              {kept.length > 0 && <MapView label={t("mapLabel")} pins={pins} lines={lines} />}
            </>
          )}
        </>
      )}

      <Sheet open={sheet === "stop"} onClose={() => setSheet(null)} title={t("addStop")}>
        <AddStop day={day} onAdd={async (time, placeId) => { await run(() => tripsApi.addStop(day.date, time, placeId)); setSheet(null); }} />
      </Sheet>
      <Sheet open={sheet === "places"} onClose={() => setSheet(null)} title={t("places")}>
        <Places day={day} run={run} />
      </Sheet>
      <Sheet open={sheet === "range"} onClose={() => setSheet(null)} title={t("rangeButton")}>
        <RangeForm onSave={async (km) => { await run(() => tripsApi.setRange(km)); setSheet(null); }} />
      </Sheet>
    </>
  );
}

function FuelCard({ day, onRange }: { day: TripDay; onRange: () => void }) {
  const { t, i18n } = useTranslation("trips");
  const s = day.summary;
  const n = (v: number) => v.toLocaleString(i18n.language, { maximumFractionDigits: 1 });
  return (
    <section className="block card-block">
      <div className="block-head">
        <div>
          <span className="tile-label">{t("fuelLeft")}</span>
          <div className="hero-value">{s.fuel_left_l === null ? "—" : `${n(s.fuel_left_l)} L`}</div>
          {s.range_left_km !== null && <span className="muted">{t("range", { km: n(s.range_left_km) })}</span>}
        </div>
        <button className="btn btn-soft" onClick={onRange}>{t("rangeButton")}</button>
      </div>
      {s.fuel_left_l === null
        ? <p className="muted">{t("unknownFuel")}</p>
        : <p className={`notice ${s.refill ? "bad" : ""}`} role={s.refill ? "alert" : undefined}>{t(s.refill ? "refill" : "enough", { liters: n(s.after_plan_l ?? 0) })}</p>}
      <p className="muted small">
        {t("toDrive", { km: n(s.remaining_km) })} · {t("dayKm", { km: n(s.day_km) })} · {s.estimated ? "≈ " : ""}{n(s.current_km)} km
      </p>
      {s.unlogged_km !== 0 && <p className="muted small">{t(s.unlogged_km > 0 ? "unlogged" : "overLogged", { km: n(Math.abs(s.unlogged_km)) })}</p>}
    </section>
  );
}

function StopRow({ stop, prev, next, run }: { stop: TripStop; prev?: TripStop; next?: TripStop; run: Run }) {
  const { t, i18n } = useTranslation("trips");
  const [time, setTime] = useState(stop.time);
  const [km, setKm] = useState("");
  const commitTime = () => { if (time && time !== stop.time) void run(() => tripsApi.updateStop(stop.id, { time })); };
  const details = [
    stop.km !== null && `${stop.km.toLocaleString(i18n.language)} km`,
    stop.duration_s !== null && t("min", { n: Math.round(stop.duration_s / 60) }),
    !!stop.delay_s && stop.delay_s >= 60 && t("traffic", { n: Math.round(stop.delay_s / 60) }),
    stop.source === "reused" && t("reused"),
    stop.source === "manual" && t("typed"),
  ].filter(Boolean).join(" · ");

  return (
    <li className={`trip-row ${stop.cancelled ? "off" : ""}`}>
      <input type="time" aria-label={`${t("time")} · ${stop.place.name}`} value={time} onChange={(e) => setTime(e.target.value)} onBlur={commitTime}
        onKeyDown={(e) => { if (e.key === "Enter") commitTime(); }} />
      <div className="row-main">
        <strong>{stop.place.name}{stop.cancelled ? <span className="tag">{t("cancelled")}</span> : stop.done && <span className="tag">{t("done")}</span>}</strong>
        {!stop.cancelled && <span className="muted">{stop.km === null ? t("noKm") : details}</span>}
      </div>
      <div className="trip-actions">
        {stop.km === null && !stop.cancelled && (
          <form className="inline" onSubmit={(e) => { e.preventDefault(); if (km !== "") void run(() => tripsApi.updateStop(stop.id, { km: Number(km) })); }}>
            <input type="number" inputMode="decimal" min={0} max={2000} step="0.1" aria-label={t("km")} placeholder={t("km")} value={km} onChange={(e) => setKm(e.target.value)} />
            <button className="text-btn" type="submit">{t("save")}</button>
            <button className="text-btn" type="button" onClick={() => void run(() => tripsApi.retryStop(stop.id))}>{t("retry")}</button>
          </form>
        )}
        <button type="button" className="icon-btn" disabled={!prev} aria-label={t("up")} onClick={() => void run(() => tripsApi.swap(stop.id, prev!.id))}><span className="flip"><Icon name="chevron" size={16} /></span></button>
        <button type="button" className="icon-btn" disabled={!next} aria-label={t("down")} onClick={() => void run(() => tripsApi.swap(stop.id, next!.id))}><span className="flop"><Icon name="chevron" size={16} /></span></button>
        <button type="button" className="text-btn" onClick={() => void run(() => tripsApi.updateStop(stop.id, { cancelled: !stop.cancelled }))}>{t(stop.cancelled ? "restore" : "cancel")}</button>
        <button type="button" className="icon-btn subtle" aria-label={`${t("remove")} · ${stop.place.name}`} onClick={() => void run(() => tripsApi.deleteStop(stop.id))}><Icon name="trash" size={16} /></button>
      </div>
    </li>
  );
}

function AddStop({ day, onAdd }: { day: TripDay; onAdd: (time: string, placeId: number) => Promise<void> }) {
  const { t } = useTranslation("trips");
  const [time, setTime] = useState(() => nextTime(day));
  const [other, setOther] = useState(false);
  const [busy, setBusy] = useState(false);
  const add = async (id: number) => {
    if (busy || !time) return;
    setBusy(true);
    await onAdd(time, id);
    setBusy(false);
  };
  return (
    <div className="form">
      <label className="field"><span>{t("time")}</span><input type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></label>
      <div className="chips">
        {day.places.map((p) => <button key={p.id} type="button" className="chip" disabled={busy} onClick={() => void add(p.id)}>{p.name}</button>)}
        <button type="button" className={`chip ${other ? "on" : ""}`} onClick={() => setOther(!other)}>{t("elsewhere")}</button>
      </div>
      {other && time && <PlacePicker askSave saveByDefault={false} center={day.start_place} onCreated={add} />}
    </div>
  );
}

function Places({ day, run }: { day: TripDay; run: Run }) {
  const { t } = useTranslation("trips");
  // Remounts the picker after each save so it starts empty.
  const [added, setAdded] = useState(0);
  return (
    <div className="form">
      {day.places.length > 0 && (
        <ul className="list">
          {day.places.map((p: Place) => (
            <li key={p.id} className="row">
              <div className="row-main"><strong>{p.name}{p.is_home && <span className="tag">{t("home")}</span>}</strong></div>
              {!p.is_home && <button type="button" className="text-btn" onClick={() => void run(() => tripsApi.setHome(p.id))}>{t("setHome")}</button>}
              <button type="button" className="icon-btn subtle" aria-label={`${t("remove")} · ${p.name}`} onClick={() => void run(() => tripsApi.removePlace(p.id))}><Icon name="trash" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      <h3>{t("addPlace")}</h3>
      <PlacePicker key={added} askSave={false} saveByDefault center={day.start_place} onCreated={async () => { await run(async () => {}); setAdded((n) => n + 1); }} />
    </div>
  );
}

function RangeForm({ onSave }: { onSave: (km: number) => Promise<void> }) {
  const { t } = useTranslation("trips");
  const [km, setKm] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    await onSave(Number(km));
    setBusy(false);
  };
  return (
    <form className="form" onSubmit={(e) => void submit(e)}>
      <label className="field"><span>{t("rangeLabel")}</span>
        <input className="big-input" autoFocus required type="number" inputMode="numeric" min={0} max={2000} value={km} onChange={(e) => setKm(e.target.value)} />
      </label>
      <button className="btn btn-block" type="submit" disabled={busy}>{t("save")}</button>
    </form>
  );
}
