export interface Place {
  id: number;
  name: string;
  lat: number;
  lon: number;
  saved: boolean;
  is_home: boolean;
}

export interface TripStop {
  id: number;
  time: string; // HH:MM
  place: Place;
  km: number | null;
  duration_s: number | null;
  delay_s: number | null;
  cancelled: boolean;
  done: boolean;
  source: "provider" | "reused" | "manual" | null;
  geometry: [number, number][] | null;
}

export interface TripDay {
  date: string;
  today: string;
  start_place: Place | null;
  places: Place[];
  stops: TripStop[];
  summary: {
    day_km: number;
    remaining_km: number;
    current_km: number;
    estimated: boolean;
    fuel_left_l: number | null;
    range_left_km: number | null;
    after_plan_l: number | null;
    refill: boolean;
    unlogged_km: number;
  };
}

export interface TripHistory {
  days: number;
  km: number;
  unlogged_km: number;
  delay_min: number;
  fuel_l: number;
  unlogged_l: number;
  by_place: { name: string; trips: number; km: number; delay_min: number; fuel_l: number }[];
  by_time: { slot: "morning" | "midday" | "evening"; km: number; delay_min: number; fuel_l: number }[];
}
