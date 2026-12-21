// The app opens from the service worker's copy, so an expired or ended Cloudflare Access
// session never shows the sign-in page on its own: only the data requests are redirected.

/** A page that always goes to the network, so Access can ask for a sign-in. */
export const SIGN_IN_PATH = "/api/login";

/** True when Access answers with a redirect to its sign-in page. False when offline. */
export async function signedOut(): Promise<boolean> {
  try {
    return (await fetch("/api/me", { redirect: "manual" })).type === "opaqueredirect";
  } catch {
    return false;
  }
}
