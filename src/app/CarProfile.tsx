import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./api";
import type { Car } from "../shared/types";

export function CarProfile() {
  const { t } = useTranslation();
  const [car, setCar] = useState<Car | null>(null);
  const [status, setStatus] = useState<"idle" | "saved" | "invalid" | "error">("idle");

  useEffect(() => {
    api.car().then(setCar, () => setStatus("error"));
  }, []);

  if (!car) return status === "error" ? <p role="alert">{t("app.error")}</p> : <p>{t("app.loading")}</p>;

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
    <form onSubmit={(e) => void submit(e)}>
      <h2>{t("car.title")}</h2>
      <label>{t("car.model")}
        <input required value={car.model} onChange={(e) => set("model", e.target.value)} />
      </label>
      <label>{t("car.fuel")}
        <input value={t("car.fuelSansPlomb")} disabled />
      </label>
      <label>{t("car.year")}
        <input type="number" inputMode="numeric" value={car.year ?? ""}
          onChange={(e) => set("year", e.target.value ? Number(e.target.value) : null)} />
      </label>
      <label>{t("car.plate")}
        <input value={car.plate ?? ""} onChange={(e) => set("plate", e.target.value || null)} />
      </label>
      <label>{t("car.purchaseDate")}
        <input type="date" value={car.purchase_date ?? ""} onChange={(e) => set("purchase_date", e.target.value || null)} />
      </label>
      <label>{t("car.km")}
        <input required type="number" inputMode="numeric" min={0} value={car.start_km}
          onChange={(e) => set("start_km", Number(e.target.value))} />
      </label>
      <button type="submit">{t("car.save")}</button>
      {status === "saved" && <p role="status">{t("car.saved")}</p>}
      {status === "invalid" && <p role="alert">{t("car.invalid")}</p>}
    </form>
  );
}
