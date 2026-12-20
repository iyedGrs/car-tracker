import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError } from "./api";
import { CarProfile } from "./CarProfile";
import { Maintenance } from "./maintenance/Maintenance";
import { Dashboard } from "./dashboard/Dashboard";
import { FuelLog } from "./FuelLog";
import { LANGUAGES } from "./i18n";
import type { Language, User } from "../shared/types";

export function App() {
  const { t, i18n } = useTranslation();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<number | "other" | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.me().then(
      (u) => {
        setUser(u);
        void i18n.changeLanguage(u.language);
        document.documentElement.lang = u.language;
      },
      (e: unknown) => setError(e instanceof ApiError ? e.status : "other"),
    );
  }, [i18n]);

  useEffect(load, [load]);

  const changeLanguage = async (language: Language) => {
    const updated = await api.setLanguage(language);
    setUser(updated);
    await i18n.changeLanguage(language);
    document.documentElement.lang = language;
  };

  if (error === 403) return <main><p role="alert">{t("auth.forbidden")}</p></main>;
  if (error !== null) {
    return (
      <main>
        <p role="alert">{t("app.error")}</p>
        <button onClick={load}>{t("app.retry")}</button>
      </main>
    );
  }
  if (!user) return <main><p>{t("app.loading")}</p></main>;

  return (
    <main>
      <header>
        <h1>{t("app.title")}</h1>
        <label>
          <span className="sr-only">{t("settings.language")}</span>
          <select value={user.language} onChange={(e) => void changeLanguage(e.target.value as Language)}>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>{l.toUpperCase()}</option>
            ))}
          </select>
        </label>
      </header>
      <p className="muted">{t("auth.signedInAs", { email: user.email })}</p>
      <Dashboard />
      <FuelLog userId={user.id} />
      <CarProfile />
      <Maintenance />
    </main>
  );
}
