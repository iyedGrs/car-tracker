import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import fr from "./fr.json";
import en from "./en.json";
import dashboardFr from "./dashboard.fr.json";
import dashboardEn from "./dashboard.en.json";
import maintenanceFr from "./maintenance.fr.json";
import maintenanceEn from "./maintenance.en.json";
import uiFr from "./ui.fr.json";
import uiEn from "./ui.en.json";

export const LANGUAGES = ["fr", "en"] as const;

void i18n.use(initReactI18next).init({
  resources: {
    fr: { translation: fr, dashboard: dashboardFr, maintenance: maintenanceFr, ui: uiFr },
    en: { translation: en, dashboard: dashboardEn, maintenance: maintenanceEn, ui: uiEn },
  },
  lng: "fr",
  fallbackLng: "fr",
  interpolation: { escapeValue: false },
});

export default i18n;
