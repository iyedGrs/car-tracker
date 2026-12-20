import { useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import en from "../i18n/maintenance.en.json";
import fr from "../i18n/maintenance.fr.json";
import { RemindersView } from "./RemindersView";
import { ServicesView } from "./ServicesView";
import { SettingsView } from "./SettingsView";
import "./maintenance.css";

// Own translation namespace, so this step does not touch the shared translation files.
i18n.addResourceBundle("en", "maintenance", en, true, true);
i18n.addResourceBundle("fr", "maintenance", fr, true, true);

const TABS = ["reminders", "services", "settings"] as const;

export function Maintenance() {
  const { t } = useTranslation("maintenance");
  const [tab, setTab] = useState<(typeof TABS)[number]>("reminders");
  return (
    <section>
      <h2>{t("title")}</h2>
      <div role="tablist" className="tabs">
        {TABS.map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} className={tab === x ? "" : "secondary"} onClick={() => setTab(x)}>{t(`tabs.${x}`)}</button>
        ))}
      </div>
      {tab === "reminders" && <RemindersView />}
      {tab === "services" && <ServicesView />}
      {tab === "settings" && <SettingsView />}
    </section>
  );
}
