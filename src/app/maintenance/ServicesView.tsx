import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { maintenanceApi } from "./api";
import { fmtDate, fmtDt, fmtKm, itemName, todayIso } from "./format";
import { useCurrentKm } from "../odometer";
import { Icon } from "../ui/Icon";
import { Choice, Sheet } from "../ui/Sheet";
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

export function ServicesView({ autoNew = false }: { autoNew?: boolean }) {
  const { t, i18n } = useTranslation("maintenance");
  const { t: tu } = useTranslation("ui");
  const lang = i18n.language;
  const [services, setServices] = useState<Service[] | null>(null);
  const [types, setTypes] = useState<ItemType[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [draft, setDraft] = useState<Draft | null>(autoNew ? emptyDraft() : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const odometer = useCurrentKm();

  const load = useCallback(() => {
    Promise.all([maintenanceApi.services(), maintenanceApi.itemTypes(), maintenanceApi.people()]).then(
      ([s, ty, p]) => { setServices(s); setTypes(ty); setPeople(p); setError(false); },
      () => setError(true),
    );
  }, []);
  useEffect(load, [load]);

  if (error && !draft) return <div className="center-state"><p role="alert">{t("error")}</p><button className="btn" onClick={load}>{t("retry")}</button></div>;
  if (!services) return <div className="skel" style={{ height: "14rem" }} aria-busy="true" />;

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

  const current = draft ? services.find((s) => s.id === draft.id) : undefined;
  const set = (patch: Partial<Draft>) => draft && setDraft({ ...draft, ...patch });

  return (
    <>
      <button className="btn btn-block" onClick={() => setDraft(emptyDraft())}><Icon name="plus" size={18} /> {t("newService")}</button>

      {services.length === 0 ? (
        <div className="empty"><Icon name="wrench" size={28} /><p>{t("noServices")}</p></div>
      ) : (
        <ul className="list">
          {services.map((s) => (
            <li key={s.id} className="row row-top">
              <div className="row-main">
                <strong>{fmtDate(s.date, lang)} · {fmtKm(s.km, lang)}</strong>
                <span>{s.items.map((i) => { const ty = types.find((x) => x.id === i.item_type_id); return ty ? itemName(ty, t) : "?"; }).join(", ")}</span>
                <span className="muted small">
                  {[s.garage, s.paid_by_name ? t("paidByName", { name: s.paid_by_name }) : t("addedBy", { name: s.added_by_name })].filter(Boolean).join(" · ")}
                </span>
                <div className="row-actions">
                  {s.receipt_type && <a className="text-btn" href={maintenanceApi.receiptUrl(s.id)} target="_blank" rel="noreferrer"><Icon name="receipt" size={16} /> {t("viewReceipt")}</a>}
                  <button className="text-btn" onClick={() => edit(s)}><Icon name="edit" size={16} /> {t("edit")}</button>
                  <button className="text-btn danger" onClick={() => void remove(s)}><Icon name="trash" size={16} /> {t("delete")}</button>
                </div>
              </div>
              {s.total_cost !== null && <strong className="amount">{fmtDt(s.total_cost, lang)}</strong>}
            </li>
          ))}
        </ul>
      )}

      <Sheet open={draft !== null} onClose={() => setDraft(null)} title={draft?.id == null ? t("newService") : t("editService")}>
        {draft && (
          <form className="form" onSubmit={(e) => void submit(e)}>
            <div className="field-pair">
              <label className="field"><span>{t("date")}</span><input required type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} /></label>
              <label className="field"><span>{t("km")}</span><input required type="number" inputMode="numeric" min={0} value={draft.km} placeholder={odometer ? String(odometer.current_km) : undefined} onChange={(e) => set({ km: e.target.value })} />
                {odometer && <small>{tu("odo.current", { km: `${odometer.estimated ? "≈ " : ""}${fmtKm(odometer.current_km, lang)}`.replace(/\s*km$/, "") })}</small>}
              </label>
            </div>

            <fieldset className="field">
              <legend>{t("itemsDone")}</legend>
              <div className="chips">
                {types.filter((ty) => ty.active || draft.items[ty.id]).map((ty) => {
                  const on = !!draft.items[ty.id];
                  return (
                    <button key={ty.id} type="button" className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => {
                      const items = { ...draft.items };
                      if (on) delete items[ty.id]; else items[ty.id] = { detail: "", cost: "" };
                      set({ items });
                    }}>
                      {on && <Icon name="check" size={14} />}{itemName(ty, t)}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="field-pair">
              <label className="field"><span>{t("totalCost")}</span><input type="number" inputMode="decimal" step="0.001" min={0} value={draft.total} onChange={(e) => set({ total: e.target.value })} /></label>
              <label className="field"><span>{t("garage")}</span><input value={draft.garage} onChange={(e) => set({ garage: e.target.value })} /></label>
            </div>

            <div className="field">
              <span>{t("paidBy")}</span>
              <Choice label={t("paidBy")} value={draft.paidBy} onChange={(v) => set({ paidBy: v })}
                options={[{ value: "", label: "–" }, ...people.map((p) => ({ value: String(p.id), label: p.name }))]} />
            </div>

            <details className="disclosure">
              <summary>{tu("fuel.more")} <span className="muted">· {t("detail")}, {t("receipt").toLowerCase()}, {t("notes").toLowerCase()}</span></summary>
              <div className="form">
                {types.filter((ty) => draft.items[ty.id]).map((ty) => {
                  const sel = draft.items[ty.id];
                  return (
                    <div key={ty.id} className="field">
                      <span>{itemName(ty, t)}</span>
                      <div className="field-pair">
                        <input aria-label={`${itemName(ty, t)} – ${t("detail")}`} placeholder={t("detail")} value={sel.detail} onChange={(e) => set({ items: { ...draft.items, [ty.id]: { ...sel, detail: e.target.value } } })} />
                        <input aria-label={`${itemName(ty, t)} – ${t("itemCost")}`} placeholder={t("itemCost")} type="number" inputMode="decimal" step="0.001" min={0} value={sel.cost} onChange={(e) => set({ items: { ...draft.items, [ty.id]: { ...sel, cost: e.target.value } } })} />
                      </div>
                    </div>
                  );
                })}
                <label className="field"><span>{t("receipt")}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={(e) => set({ file: e.target.files?.[0] ?? null })} />
                </label>
                {current?.receipt_type && (
                  <label className="check"><input type="checkbox" checked={draft.removeReceipt} onChange={(e) => set({ removeReceipt: e.target.checked })} />{t("removeReceipt")}</label>
                )}
                <label className="field"><span>{t("notes")}</span><textarea rows={2} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
              </div>
            </details>

            {error && <p role="alert" className="error">{t("error")}</p>}
            <button className="btn btn-block" type="submit" disabled={saving}>{t("save")}</button>
          </form>
        )}
      </Sheet>
    </>
  );
}
