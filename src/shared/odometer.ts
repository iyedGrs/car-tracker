// Every place a real odometer number is typed, seen as one list.
export type EntryKind = "purchase" | "reading" | "fill" | "service";

export interface OdometerEntry {
  kind: EntryKind;
  id: number;
  date: string; // YYYY-MM-DD
  /** Tunisia local "YYYY-MM-DDTHH:MM"; only meaningful when `timed`. */
  at: string;
  timed: boolean;
  km: number;
}

export interface Candidate {
  date: string;
  /** Set only when the time of day is really known. */
  at?: string | null;
  km: number;
}

/**
 * Gives date-only entries a place within their day. Next to entries with a time, they go after the
 * last one that is not higher, so a low number without a time never counts as the latest.
 */
export function placeEntries(entries: OdometerEntry[]): OdometerEntry[] {
  return entries.map((e) => {
    if (e.timed) return e;
    const sameDay = entries.filter((o) => o.timed && o.date === e.date);
    if (!sameDay.length) return { ...e, at: `${e.date}T23:59` };
    const before = sameDay.filter((o) => o.km <= e.km).map((o) => o.at).sort().at(-1);
    return { ...e, at: before ?? `${e.date}T00:00` };
  });
}

/** An odometer never goes back: the entry that `c` contradicts, if any. Unknown times of one day are not compared. */
export function findConflict(entries: OdometerEntry[], c: Candidate): OdometerEntry | null {
  const clash = entries.filter((e) => {
    const bothTimed = !!c.at && e.timed && e.date === c.date;
    const earlier = bothTimed ? e.at < c.at! : e.date < c.date;
    const later = bothTimed ? e.at > c.at! : e.date > c.date;
    return (earlier && e.km > c.km) || (later && e.km < c.km);
  });
  // The furthest from the typed number explains the problem best.
  return clash.sort((a, b) => Math.abs(b.km - c.km) - Math.abs(a.km - c.km))[0] ?? null;
}
