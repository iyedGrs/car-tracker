export type Language = "fr" | "en";

export interface User {
  id: number;
  email: string;
  name: string;
  language: Language;
}

export interface Car {
  id: number;
  model: string;
  year: number | null;
  fuel_type: string;
  plate: string | null;
  purchase_date: string | null;
  start_km: number;
}

export type CarInput = Pick<Car, "model" | "year" | "plate" | "purchase_date" | "start_km">;
