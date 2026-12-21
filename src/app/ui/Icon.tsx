// Small inline icon set (stroke icons, 24px grid). No dependency needed.
const PATHS = {
  route: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  home: "M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10",
  fuel: "M4 20V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15M3 20h12M4 10h10M14 8h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8.5L18 6",
  wrench: "M14.5 5.5a4.5 4.5 0 0 0 4.9 6.1L12 19a2.1 2.1 0 0 1-3-3l7.4-7.4a4.5 4.5 0 0 1-1.9-3.1ZM14.5 5.5 17 3l1 3 3 1-2.5 2.5",
  more: "M4 6h16M4 12h16M4 18h16",
  plus: "M12 5v14M5 12h14",
  gauge: "M12 14l4-4M4.5 17a9 9 0 1 1 15 0",
  close: "M6 6l12 12M18 6 6 18",
  chevron: "m9 6 6 6-6 6",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6",
  download: "M12 4v11m0 0-4-4m4 4 4-4M5 20h14",
  check: "m5 12.5 4.5 4.5L19 7",
  alert: "M12 8v5m0 3.5v.5M10.3 4.2 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z",
  car: "M5 16v3M19 16v3M3 12l2-6a2 2 0 0 1 2-1.5h10A2 2 0 0 1 19 6l2 6v4H3v-4ZM3 12h18M7 14h.01M17 14h.01",
  doc: "M7 3h7l5 5v13H7V3ZM14 3v5h5M10 13h6M10 17h6",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9Z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0",
  logout: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17v.01",
  edit:"M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
