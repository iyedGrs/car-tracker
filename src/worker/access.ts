// Verifies the Cloudflare Access JWT (Cf-Access-Jwt-Assertion) with WebCrypto.

interface Jwk extends JsonWebKey {
  kid: string;
}

let keyCache: { domain: string; keys: Jwk[]; at: number } | null = null;

const b64urlToBytes = (s: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const parsePart = <T>(s: string): T => JSON.parse(new TextDecoder().decode(b64urlToBytes(s))) as T;

async function getKeys(domain: string): Promise<Jwk[]> {
  if (keyCache && keyCache.domain === domain && Date.now() - keyCache.at < 3_600_000) return keyCache.keys;
  const res = await fetch(`https://${domain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("Cannot fetch Access keys");
  const { keys } = (await res.json()) as { keys: Jwk[] };
  keyCache = { domain, keys, at: Date.now() };
  return keys;
}

/** Returns the authenticated email, or null when the token is missing or invalid. */
export async function verifyAccessJwt(token: string | undefined, domain: string, aud: string): Promise<string | null> {
  if (!token || !domain || !aud) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = parsePart<{ kid: string; alg: string }>(parts[0]);
    const payload = parsePart<{ email?: string; aud?: string[]; exp?: number; iss?: string }>(parts[1]);
    if (header.alg !== "RS256") return null;
    if (payload.iss !== `https://${domain}`) return null;
    if (!payload.aud?.includes(aud)) return null;
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
    const jwk = (await getKeys(domain)).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      b64urlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    return ok && payload.email ? payload.email.toLowerCase() : null;
  } catch {
    return null;
  }
}
