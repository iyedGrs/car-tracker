import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Choice } from "../ui/Sheet";
import { tripsApi, type Found } from "./api";
import { MapView } from "./MapView";

type Mode = "search" | "map" | "here";

/** Picks a place by search, map pin or current location, then creates it. */
export function PlacePicker({ saveByDefault, askSave, center, onCreated }: {
  saveByDefault: boolean; askSave: boolean; center: { lat: number; lon: number } | null; onCreated: (id: number) => Promise<void>;
}) {
  const { t } = useTranslation("trips");
  const [mode, setMode] = useState<Mode>("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Found[] | "down" | null>(null);
  const [spot, setSpot] = useState<{ lat: number; lon: number } | null>(null);
  const [name, setName] = useState("");
  const [save, setSave] = useState(saveByDefault);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setResults(await tripsApi.search(query.trim()).catch(() => "down" as const));
  };

  const locate = () => {
    setMessage(null);
    if (!navigator.geolocation) return setMessage(t("locateFailed"));
    navigator.geolocation.getCurrentPosition(
      (p) => setSpot({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => setMessage(t("locateFailed")),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !spot || !name.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      const { id } = await tripsApi.addPlace({ name: name.trim(), ...spot, saved: save });
      await onCreated(id);
    } catch {
      setMessage(t("error"));
      setBusy(false);
    }
  };

  return (
    <div className="form">
      <Choice label={t("elsewhere")} value={mode} onChange={(m) => { setMode(m); setSpot(null); setMessage(null); }}
        options={[{ value: "search", label: t("search") }, { value: "map", label: t("map") }, { value: "here", label: t("here") }]} />

      {mode === "search" && (
        <>
          <form className="add-row" onSubmit={(e) => void search(e)}>
            <input aria-label={t("search")} placeholder={t("searchHint")} value={query} onChange={(e) => setQuery(e.target.value)} />
            <button className="btn btn-soft" type="submit">{t("search")}</button>
          </form>
          {results === "down" && <p className="error" role="alert">{t("searchDown")}</p>}
          {Array.isArray(results) && results.length === 0 && <p className="muted">{t("noResults")}</p>}
          {Array.isArray(results) && results.length > 0 && (
            <ul className="list">
              {results.map((r, i) => (
                <li key={i} className="row">
                  <button type="button" className="row-main row-btn" onClick={() => { setSpot({ lat: r.lat, lon: r.lon }); setName(r.name); setResults(null); }}>
                    <strong>{r.name}</strong><span className="muted">{r.address}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {mode === "map" && (
        <>
          <MapView label={t("map")} center={center} pins={spot ? [{ ...spot, label: "" }] : []} onPick={(lat, lon) => setSpot({ lat, lon })} />
          <p className="muted small">{t("tapMap")}</p>
        </>
      )}
      {mode === "here" && <button type="button" className="btn btn-soft" onClick={locate}>{t("locate")}</button>}

      {spot && (
        <form className="form" onSubmit={(e) => void create(e)}>
          <p className="ok-text">{t("picked")}</p>
          <label className="field"><span>{t("name")}</span>
            <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {askSave && (
            <label className="check"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> {t("savePlace")}</label>
          )}
          <button className="btn btn-block" type="submit" disabled={busy}>{t("save")}</button>
        </form>
      )}
      {message && <p className="error" role="alert">{message}</p>}
    </div>
  );
}
