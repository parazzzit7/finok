export const PWA_VALUE_KEY = "finok-pwa-value-achieved";
export const PWA_VALUE_EVENT = "finok:pwa-value-achieved";

export function markPwaValueAchieved() {
  if (typeof window === "undefined") return;
  localStorage.setItem(PWA_VALUE_KEY, new Date().toISOString());
  window.dispatchEvent(new Event(PWA_VALUE_EVENT));
}
