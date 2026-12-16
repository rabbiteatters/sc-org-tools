/**
 * Site vs tool roots.
 *
 * BASE_URL = site origin (+ Pages basePath), e.g. http://127.0.0.1:4173/sc-org-tools
 * APP_ROOT = first tool path after login (default /mine). Empty means site root.
 */
export function siteBase(defaultUrl = "http://127.0.0.1:3000") {
  return (process.env.BASE_URL ?? defaultUrl).replace(/\/$/, "");
}

export function appBase(defaultUrl = "http://127.0.0.1:3000") {
  const site = siteBase(defaultUrl);
  const root = (process.env.APP_ROOT ?? "/mine").replace(/\/$/, "");
  return root ? `${site}${root}` : site;
}
