import type { Forecast } from "@/lib/types";

export type NotificationPreferences = {
  enabled: boolean;
  reminderHour: number;
  daysBefore: number;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: false,
  reminderHour: 9,
  daysBefore: 1
};

export async function requestNotificationPermission(): Promise<"granted" | "denied" | "unsupported"> {
  if (isNative()) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const result = await LocalNotifications.requestPermissions();
    return result.display === "granted" ? "granted" : "denied";
  }
  if (!("Notification" in window)) return "unsupported";
  return Notification.requestPermission().then(result => result === "granted" ? "granted" : "denied");
}

export async function scheduleForecastNotifications(forecasts: Forecast[], preferences: NotificationPreferences) {
  if (!preferences.enabled || !isNative()) return 0;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) {
    await LocalNotifications.cancel({ notifications: pending.notifications.map(item => ({ id: item.id })) });
  }
  const notifications = nextOccurrences(forecasts, preferences).map((item, index) => ({
    id: notificationId(item.forecast.id, index),
    title: item.forecast.type === "income" ? "Ожидается поступление" : "Предстоящий платёж",
    body: `${item.forecast.comment || "Финансовое событие"}: ${formatAmount(item.forecast.amount)}`,
    schedule: { at: item.at },
    extra: { forecastId: item.forecast.id, occurrenceDate: item.occurrenceDate }
  }));
  if (notifications.length) await LocalNotifications.schedule({ notifications });
  return notifications.length;
}

export function isNative() {
  return typeof window !== "undefined" && Boolean((window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
}

function nextOccurrences(forecasts: Forecast[], preferences: NotificationPreferences) {
  const now = new Date();
  const horizon = new Date(now);
  horizon.setMonth(horizon.getMonth() + 12);
  const result: Array<{ forecast: Forecast; at: Date; occurrenceDate: string }> = [];
  for (const forecast of forecasts.filter(item => item.subscriptionStatus !== "cancelled")) {
    let date = new Date(`${forecast.startDate}T12:00:00`);
    while (date <= horizon && result.length < 60) {
      if ((!forecast.endDate || date <= new Date(`${forecast.endDate}T23:59:59`)) && date >= now) {
        const at = new Date(date);
        at.setDate(at.getDate() - preferences.daysBefore);
        at.setHours(preferences.reminderHour, 0, 0, 0);
        if (at > now) result.push({ forecast, at, occurrenceDate: date.toISOString().slice(0, 10) });
      }
      if (forecast.repeat === "once") break;
      if (forecast.repeat === "weekly") date.setDate(date.getDate() + 7);
      if (forecast.repeat === "monthly") date.setMonth(date.getMonth() + 1);
      if (forecast.repeat === "yearly") date.setFullYear(date.getFullYear() + 1);
    }
  }
  return result.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 60);
}

function notificationId(value: string, index: number) {
  let hash = index + 1;
  for (let i = 0; i < value.length; i += 1) hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
  return Math.abs(hash) || index + 1;
}

function formatAmount(amount: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(amount);
}
