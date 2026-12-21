import { fake } from "./fake";
import { tomtom } from "./tomtom";
import type { MapProvider } from "./types";

export interface MapsEnv {
  /** Which maps service to use: "tomtom" (default) or "fake". */
  MAP_PROVIDER?: string;
  /** Secret: `npx wrangler secret put TOMTOM_API_KEY`. */
  TOMTOM_API_KEY?: string;
}

export function mapProvider(env: MapsEnv): MapProvider {
  const name = env.MAP_PROVIDER || "tomtom";
  if (name === "fake") return fake;
  if (name === "tomtom") return tomtom(env.TOMTOM_API_KEY ?? "");
  throw new Error(`Unknown MAP_PROVIDER: ${name}`);
}
