import type {
  Deadline, DeadlineInput, ItemType, ItemTypeInput, Person, RemindersResponse, Service, ServiceInput,
} from "../../shared/maintenance";

import { kmFetch } from "../odometer";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await kmFetch(`/api/maintenance${path}`, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}
const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
  headers: { "Content-Type": "application/json" },
});

export const maintenanceApi = {
  reminders: () => req<RemindersResponse>("/reminders"),
  people: () => req<Person[]>("/people"),
  itemTypes: () => req<ItemType[]>("/item-types"),
  saveItemType: (id: number | null, input: ItemTypeInput) =>
    req(id === null ? "/item-types" : `/item-types/${id}`, json(id === null ? "POST" : "PUT", input)),
  services: () => req<Service[]>("/services"),
  saveService: (id: number | null, input: ServiceInput) =>
    req<{ id?: number }>(id === null ? "/services" : `/services/${id}`, json(id === null ? "POST" : "PUT", input)),
  deleteService: (id: number) => req(`/services/${id}`, { method: "DELETE" }),
  uploadReceipt: (id: number, file: File) =>
    req(`/services/${id}/receipt`, { method: "PUT", body: file, headers: { "Content-Type": file.type } }),
  deleteReceipt: (id: number) => req(`/services/${id}/receipt`, { method: "DELETE" }),
  receiptUrl: (id: number) => `/api/maintenance/services/${id}/receipt`,
  addReading: (date: string, km: number) => req("/odometer", json("POST", { date, km })),
  deadlines: () => req<Deadline[]>("/deadlines"),
  saveDeadline: (id: number | null, input: DeadlineInput) =>
    req(id === null ? "/deadlines" : `/deadlines/${id}`, json(id === null ? "POST" : "PUT", input)),
  deleteDeadline: (id: number) => req(`/deadlines/${id}`, { method: "DELETE" }),
};
