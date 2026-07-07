const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

const normalizeHostname = (hostname: string): string =>
  hostname.toLowerCase().replace(/^\[(.*)\]$/, "$1");

export const isLocalHostname = (hostname: string): boolean =>
  localHosts.has(normalizeHostname(hostname));

export const isLocalPublicApiHost = (apiPublicBaseUrl: string): boolean => {
  try {
    return isLocalHostname(new URL(apiPublicBaseUrl).hostname);
  } catch {
    return false;
  }
};
