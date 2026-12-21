import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./api";
import { Icon } from "./ui/Icon";
import type { Car } from "../shared/types";

export function CarProfile() {
  const { t } = useTranslation();
  const [car, setCar] = useState<Car | null>(null);
  const [status, setStatus] = useState<"idle" | "saved" | "invalid" | "error">("idle");

  useEffect(() => {
    api.car().then(setCar, () => setStatus("error"));
  }, []);

  if (!car) return status === "error" ? <p role="alert" className="error">{t("app.error")}</p> : <div className="skel" style={{ height: "12rem" }} aria-busy="true" />;

  const set = <K extends keyof Car>(key: K, value: Car[K]) => {
    setStatus("idle");
    setCar({ ...car, [key]: value });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.saveCar({
        model: car.model,
        year: car.year,
        plate: car.plate,
        purchase_date: car.purchase_date,
        start_km: car.start_km,
      });
      setStatus("saved");
    } catch {
      setStatus("invalid");
    }
  };

  return (
    <form className="form" onSubmit={(e) => void submit(e)}>
      <div className="field-pair">
        <label className="field"><span>{t("car.model")}</span>
          <input required value={car.model} onChange={(e) => set("model", e.target.value)} />
        </label>
        <label className="field"><span>{t("car.plate")}</span>
          <input value={car.plate ?? ""} onChange={(e) => set("plate", e.target.value || null)} />
        </label>
      </div>
      <div className="field-pair">
        <label className="field"><span>{t("car.year")}</span>
          <input type="number" inputMode="numeric" value={car.year ?? ""}
            onChange={(e) => set("year", e.target.value ? Number(e.target.value) : null)} />
        </label>
        <label className="field"><span>{t("car.purchaseDate")}</span>
          <input type="date" value={car.purchase_date ?? ""} onChange={(e) => set("purchase_date", e.target.value || null)} />
        </label>
      </div>
      <label className="field"><span>{t("car.km")}</span>
        <input required type="number" inputMode="numeric" min={0} value={car.start_km}
          onChange={(e) => set("start_km", Number(e.target.value))} />
        <small>{t("car.kmHint")}</small>
      </label>
      <p className="muted small">{t("car.fuel")} : {t("car.fuelSansPlomb")}</p>
      <div className="inline">
        <button className="btn" type="submit">{t("car.save")}</button>
        {status === "saved" && <span role="status" className="ok-text"><Icon name="check" size={16} /> {t("car.saved")}</span>}
        {status === "invalid" && <span role="alert" className="error">{t("car.invalid")}</span>}
      </div>
    </form>
  );
}
