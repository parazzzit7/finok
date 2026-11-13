import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { FinOKWidgetSnapshot } from "./iosWidgetSnapshot";

type FinOKWidgetBridgePlugin = {
  writeSnapshot(options: { snapshot: string }): Promise<{ written: boolean }>;
  configureRemoteUpdates(options: { syncKey: string; apiBaseURL: string }): Promise<{ configured: boolean }>;
  getPendingDeepLink(): Promise<{ url?: string }>;
  addListener(eventName: "deepLink", listener: (event: { url: string }) => void): Promise<PluginListenerHandle>;
};

const nativeBridge = registerPlugin<FinOKWidgetBridgePlugin>("FinOKWidgetBridge");

export function isIOSNativeHost() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
}

export async function writeFinOKWidgetSnapshot(snapshot: FinOKWidgetSnapshot) {
  if (!isIOSNativeHost()) return false;
  const result = await nativeBridge.writeSnapshot({ snapshot: JSON.stringify(snapshot) });
  return result.written;
}

export async function configureFinOKWidgetRemoteUpdates(syncKey: string) {
  if (!isIOSNativeHost() || !syncKey.trim()) return false;
  const apiBaseURL = process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || window.location.origin;
  const result = await nativeBridge.configureRemoteUpdates({ syncKey, apiBaseURL });
  return result.configured;
}

export async function subscribeToFinOKDeepLinks(listener: (url: string) => void) {
  if (!isIOSNativeHost()) return undefined;
  const pending = await nativeBridge.getPendingDeepLink();
  if (pending.url) listener(pending.url);
  return nativeBridge.addListener("deepLink", event => listener(event.url));
}
