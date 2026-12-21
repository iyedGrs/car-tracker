import { kmFetch } from "./odometer";
import type { Car, CarInput, FuelFill, FuelFillInput, FuelStats, Language, User } from "../shared/types";

export class ApiError extends Error {
  constructor(public status: number) {
    super(`HTTP ${status}`);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await kmFetch(path, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as T;
}

export const api = {
  me: () => request<User>("/api/me"),
  setLanguage: (language: Language) => request<User>("/api/me", { method: "PUT", body: JSON.stringify({ language }) }),
  car: () => request<Car>("/api/car"),
  fuel: () => request<FuelData>("/api/fuel"),
  addFuel: (fill: FuelFillInput) => request<{ id: number }>("/api/fuel", { method: "POST", body: JSON.stringify(fill) }),
  deleteFuel: (id: number) => request<{ ok: true }>(`/api/fuel/${id}`, { method: "DELETE" }),
  saveCar: (car: CarInput) => request<{ ok: true }>("/api/car", { method: "PUT", body: JSON.stringify(car) }),
};

export interface FuelData {
  fills: FuelFill[];
  stats: FuelStats;
  current_price: number | null;
  users: { id: number; name: string }[];
}
