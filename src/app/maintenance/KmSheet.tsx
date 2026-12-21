import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { maintenanceApi } from "./api";
import { fmtKm, todayIso } from "./format";
import { Sheet } from "../ui/Sheet";

/** Quick odometer reading, used from Home and from the Care tab. */
export function KmSheet({ open, onClose, currentKm, realKm, onSaved }: { open: boolean; onClose: () => void; currentKm: number; realKm: number; onSaved: () => void }) {
  const { t, i18n } = useTranslation("ui");
  const { t: tm } = useTranslation("maintenance");
  const [km, setKm] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await maintenanceApi.addReading(todayIso(), Number(km));
      setKm("");
      onClose();
      onSaved();
    } catch { setFailed(true); } finally { setBusy(false); }
  };

  return (
    <Sheet open={open} onClose={onClose} title={t("km.title")}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label className="field">
          <span>{t("km.label")}</span>
          <input className="big-input" autoFocus required type="number" inputMode="numeric" min={realKm}
            placeholder={String(currentKm)} value={km} onChange={(e) => setKm(e.target.value)} />
          <small>{t("km.hint", { km: fmtKm(currentKm, i18n.language) })}</small>
        </label>
        {failed && <p role="alert" className="error">{tm("error")}</p>}
        <button className="btn btn-block" type="submit" disabled={busy}>{tm("save")}</button>
      </form>
    </Sheet>
  );
}
