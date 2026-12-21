import { createContext, useContext } from "react";

export const TABS = ["home", "trips", "fuel", "care", "more"] as const;
export type Tab = (typeof TABS)[number];
/** Something to open right after switching tab, e.g. the add fill-up sheet. */
export type Intent = "add-fuel" | "add-service" | "update-km" | null;

export interface Nav {
  go: (tab: Tab, intent?: Intent) => void;
  intent: Intent;
  clearIntent: () => void;
  me: { id: number; name: string };
}

export const NavContext = createContext<Nav | null>(null);

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useNav outside NavContext");
  return nav;
}
