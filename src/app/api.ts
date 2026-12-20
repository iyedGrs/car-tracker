import type { Car, CarInput, Language, User } from "../shared/types";

export class ApiError extends Error {
  constructor(public status: number) {
    super(`HTTP ${status}`);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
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
  saveCar: (car: CarInput) => request<{ ok: true }>("/api/car", { method: "PUT", body: JSON.stringify(car) }),
};
