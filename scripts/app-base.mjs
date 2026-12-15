/**
 * Site vs tool roots after the landing/preview split.
 *
 * BASE_URL = site origin (+ Pages basePath), e.g. http://127.0.0.1:4173/sc-org-tools
 * APP_ROOT = tool mount (default /preview)
 */
export function siteBase(defaultUrl = "http://127.0.0.1:3000") {
  return (process.env.BASE_URL ?? defaultUrl).replace(/\/$/, "");
}

export function appBase(defaultUrl = "http://127.0.0.1:3000") {
  const site = siteBase(defaultUrl);
  const root = (process.env.APP_ROOT ?? "/preview").replace(/\/$/, "");
  return root ? `${site}${root}` : site;
}
