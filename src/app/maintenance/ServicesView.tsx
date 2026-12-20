import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { maintenanceApi } from "./api";
import { fmtDate, fmtDt, fmtKm, itemName, todayIso } from "./format";
import type { ItemType, Person, Service, ServiceInput } from "../../shared/maintenance";

interface Draft {
  id: number | null;
  date: string;
  km: string;
  garage: string;
  total: string;
  notes: string;
  paidBy: string;
  items: Record<number, { detail: string; cost: string }>;
  file: File | null;
  removeReceipt: boolean;
}

const emptyDraft = (): Draft => ({ id: null, date: todayIso(), km: "", garage: "", total: "", notes: "", paidBy: "", items: {}, file: null, removeReceipt: false });
const num = (v: string) => (v.trim() === "" ? null : Number(v));

export function ServicesView() {
  const { t, i18n } = useTranslation("maintenance");
  const lang = i18n.language;
  const [services, setServices] = useState<Service[] | null>(null);
  const [types, setTypes] = useState<ItemType[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    Promise.all([maintenanceApi.services(), maintenanceApi.itemTypes(), maintenanceApi.people()]).then(
      ([s, ty, p]) => { setServices(s); setTypes(ty); setPeople(p); setError(false); },
      () => setError(true),
    );
  }, []);
  useEffect(load, [load]);

  if (error) return <div><p role="alert">{t("error")}</p><button onClick={load}>{t("retry")}</button></div>;
  if (!services) return <p>{t("loading")}</p>;

  const edit = (s: Service) =>
    setDraft({
      id: s.id, date: s.date, km: String(s.km), garage: s.garage ?? "", total: s.total_cost?.toString() ?? "", notes: s.notes ?? "",
      paidBy: s.paid_by?.toString() ?? "", file: null, removeReceipt: false,
      items: Object.fromEntries(s.items.map((i) => [i.item_type_id, { detail: i.detail ?? "", cost: i.cost?.toString() ?? "" }])),
    });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    setError(false);
    const input: ServiceInput = {
      date: draft.date, km: Number(draft.km), garage: draft.garage.trim() || null, total_cost: num(draft.total),
      notes: draft.notes.trim() || null, paid_by: draft.paidBy ? Number(draft.paidBy) : null,
      items: Object.entries(draft.items).map(([id, v]) => ({ item_type_id: Number(id), detail: v.detail.trim() || null, cost: num(v.cost) })),
    };
    try {
      const res = await maintenanceApi.saveService(draft.id, input);
      const id = draft.id ?? res.id;
      if (id !== undefined) {
        if (draft.file) await maintenanceApi.uploadReceipt(id, draft.file);
        else if (draft.removeReceipt) await maintenanceApi.deleteReceipt(id);
      }
      setDraft(null);
      load();
    } catch { setError(true); } finally { setSaving(false); }
  };

  const remove = async (s: Service) => {
    if (!window.confirm(t("confirmDelete"))) return;
    try { await maintenanceApi.deleteService(s.id); load(); } catch { setError(true); }
  };

  if (draft) {
    const current = services.find((s) => s.id === draft.id);
    const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
    return (
      <form onSubmit={(e) => void submit(e)}>
        <h3>{draft.id === null ? t("newService") : t("editService")}</h3>
        <label>{t("date")}<input required type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} /></label>
        <label>{t("km")}<input required type="number" inputMode="numeric" min={0} value={draft.km} onChange={(e) => set({ km: e.target.value })} /></label>
        <label>{t("garage")}<input value={draft.garage} onChange={(e) => set({ garage: e.target.value })} /></label>
        <label>{t("totalCost")}<input type="number" inputMode="decimal" step="0.001" min={0} value={draft.total} onChange={(e) => set({ total: e.target.value })} /></label>
        <label>{t("paidBy")}
          <select value={draft.paidBy} onChange={(e) => set({ paidBy: e.target.value })}>
            <option value="">–</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <fieldset>
          <legend>{t("itemsDone")}</legend>
          {types.filter((ty) => ty.active || draft.items[ty.id]).map((ty) => {
            const sel = draft.items[ty.id];
            return (
              <div key={ty.id} className="item-row">
                <label className="check">
                  <input type="checkbox" checked={!!sel} onChange={(e) => {
                    const items = { ...draft.items };
                    if (e.target.checked) items[ty.id] = { detail: "", cost: "" }; else delete items[ty.id];
                    set({ items });
                  }} />
                  {itemName(ty, t)}
                </label>
                {sel && (
                  <div className="inline">
                    <input aria-label={t("detail")} placeholder={t("detail")} value={sel.detail} onChange={(e) => set({ items: { ...draft.items, [ty.id]: { ...sel, detail: e.target.value } } })} />
                    <input aria-label={t("itemCost")} placeholder={t("itemCost")} type="number" inputMode="decimal" step="0.001" min={0} value={sel.cost} onChange={(e) => set({ items: { ...draft.items, [ty.id]: { ...sel, cost: e.target.value } } })} />
                  </div>
                )}
              </div>
            );
          })}
        </fieldset>
        <label>{t("notes")}<textarea rows={2} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
        <label>{t("receipt")}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={(e) => set({ file: e.target.files?.[0] ?? null })} />
        </label>
        {current?.receipt_type && (
          <label className="check"><input type="checkbox" checked={draft.removeReceipt} onChange={(e) => set({ removeReceipt: e.target.checked })} />{t("removeReceipt")}</label>
        )}
        {error && <p role="alert">{t("error")}</p>}
        <div className="inline">
          <button type="submit" disabled={saving}>{t("save")}</button>
          <button type="button" className="secondary" onClick={() => setDraft(null)}>{t("cancel")}</button>
        </div>
      </form>
    );
  }

  return (
    <div>
      <button onClick={() => setDraft(emptyDraft())}>{t("newService")}</button>
      {services.length === 0 && <p className="muted">{t("noServices")}</p>}
      <ul className="cards">
        {services.map((s) => (
          <li key={s.id} className="card">
            <strong>{fmtDate(s.date, lang)}</strong> · {fmtKm(s.km, lang)}
            {s.total_cost !== null && <> · {fmtDt(s.total_cost, lang)}</>}
            <div className="muted">
              {s.garage && <div>{s.garage}</div>}
              <div>{s.items.map((i) => { const ty = types.find((x) => x.id === i.item_type_id); return ty ? itemName(ty, t) : "?"; }).join(", ")}</div>
              <div>{t("addedBy", { name: s.added_by_name })}{s.paid_by_name && <> · {t("paidByName", { name: s.paid_by_name })}</>}</div>
            </div>
            {s.receipt_type && <a href={maintenanceApi.receiptUrl(s.id)} target="_blank" rel="noreferrer">{t("viewReceipt")}</a>}
            <div className="inline">
              <button className="secondary" onClick={() => edit(s)}>{t("edit")}</button>
              <button className="secondary" onClick={() => void remove(s)}>{t("delete")}</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
