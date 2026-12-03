/** Public base URL of the site, used for OAuth redirect URLs. */
export function appUrl(headers?: Headers): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const host = headers?.get("x-forwarded-host") ?? headers?.get("host");
  if (host) {
    const proto = headers?.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return "http://localhost:3400";
}

export const redirectUri = (base: string, platform: string) => `${base}/api/connect/${platform}/callback`;
