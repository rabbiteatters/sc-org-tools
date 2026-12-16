/** Browser event so header chips refetch after claim / verify / logout. */
export const AUTH_CHANGED_EVENT = "sc-auth-changed";

export function notifyAuthChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}
