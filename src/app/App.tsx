import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError } from "./api";
import { SIGN_IN_PATH, signedOut } from "./session";
import { Maintenance } from "./maintenance/Maintenance";
import { Dashboard } from "./dashboard/Dashboard";
import { FuelLog } from "./FuelLog";
import { More } from "./More";
import { Icon, type IconName } from "./ui/Icon";
import { NavContext, TABS, type Intent, type Nav, type Tab } from "./ui/nav";
import type { Language, User } from "../shared/types";

// Loaded on demand: the map library is only needed on this tab.
const Trips = lazy(() => import("./trips/Trips").then((m) => ({ default: m.Trips })));

const TAB_ICONS: Record<Tab, IconName> = { home: "home", trips: "route", fuel: "fuel", care: "wrench", more: "more" };

const tabFromHash = (): Tab => {
  const h = window.location.hash.slice(1);
  return (TABS as readonly string[]).includes(h) ? (h as Tab) : "home";
};

export function App() {
  const { t, i18n } = useTranslation();
  const { t: tu } = useTranslation("ui");
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<number | "other" | null>(null);
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const [intent, setIntent] = useState<Intent>(null);

  const load = useCallback(() => {
    setError(null);
    api.me().then(
      (u) => {
        setUser(u);
        void i18n.changeLanguage(u.language);
        document.documentElement.lang = u.language;
      },
      async (e: unknown) => {
        if (await signedOut()) window.location.assign(SIGN_IN_PATH);
        else setError(e instanceof ApiError ? e.status : "other");
      },
    );
  }, [i18n]);
  useEffect(load, [load]);

  // Keep the tab in the URL so the back button and a reload keep you in place.
  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const nav = useMemo<Nav | null>(() => user && {
    go: (next, nextIntent = null) => {
      setIntent(nextIntent);
      setTab(next);
      if (window.location.hash.slice(1) !== next) window.location.hash = next;
      window.scrollTo({ top: 0 });
    },
    intent,
    clearIntent: () => setIntent(null),
    me: { id: user.id, name: user.name },
  }, [user, intent]);

  const changeLanguage = async (language: Language) => {
    const updated = await api.setLanguage(language);
    setUser(updated);
    await i18n.changeLanguage(language);
    document.documentElement.lang = language;
  };

  if (error === 403) return <main className="center-state"><Icon name="alert" size={32} /><p role="alert">{t("auth.forbidden")}</p><a className="btn" href="/cdn-cgi/access/logout">{tu("more.logout")}</a></main>;
  if (error !== null) {
    return (
      <main className="center-state">
        <Icon name="alert" size={32} />
        <p role="alert">{t("app.error")}</p>
        <button className="btn" onClick={load}>{t("app.retry")}</button>
      </main>
    );
  }
  if (!user || !nav) return <main className="center-state"><div className="spinner" aria-hidden="true" /><p>{t("app.loading")}</p></main>;

  return (
    <NavContext.Provider value={nav}>
      <main className="page" key={tab}>
        {tab === "home" && <Dashboard />}
        {tab === "trips" && <Suspense fallback={<div className="skel" style={{ height: "14rem" }} />}><Trips /></Suspense>}
        {tab === "fuel" && <FuelLog userId={user.id} />}
        {tab === "care" && <Maintenance />}
        {tab === "more" && <More user={user} onLanguage={(l) => void changeLanguage(l)} />}
      </main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map((x) => (
          <a key={x} href={`#${x}`} className={tab === x ? "on" : ""} aria-current={tab === x ? "page" : undefined}
            onClick={(e) => { e.preventDefault(); nav.go(x); }}>
            <Icon name={TAB_ICONS[x]} size={22} />
            <span>{tu(`nav.${x}`)}</span>
          </a>
        ))}
      </nav>
    </NavContext.Provider>
  );
}
