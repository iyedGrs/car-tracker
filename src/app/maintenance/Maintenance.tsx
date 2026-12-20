import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { RemindersView } from "./RemindersView";
import { ServicesView } from "./ServicesView";
import { SettingsView } from "./SettingsView";
import { Choice } from "../ui/Sheet";
import { useNav } from "../ui/nav";

const TABS = ["reminders", "services", "settings"] as const;
type View = (typeof TABS)[number];

export function Maintenance() {
  const { t } = useTranslation("maintenance");
  const { t: tu } = useTranslation("ui");
  const nav = useNav();
  const [tab, setTab] = useState<View>(nav.intent === "add-service" ? "services" : "reminders");
  const [autoNew, setAutoNew] = useState(nav.intent === "add-service");

  useEffect(() => {
    if (nav.intent === "add-service") { setTab("services"); setAutoNew(true); nav.clearIntent(); }
  }, [nav]);

  const labels: Record<View, string> = { reminders: tu("care.due"), services: tu("care.history"), settings: tu("care.setup") };

  return (
    <>
      <header className="page-head"><h1>{t("title")}</h1></header>
      <Choice label={t("title")} value={tab} onChange={(v) => { setTab(v); setAutoNew(false); }}
        options={TABS.map((x) => ({ value: x, label: labels[x] }))} />
      <div className="seg-body">
        {tab === "reminders" && <RemindersView />}
        {tab === "services" && <ServicesView autoNew={autoNew} />}
        {tab === "settings" && <SettingsView />}
      </div>
    </>
  );
}
