import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.finok.mobile",
  appName: "FinOK",
  webDir: "out",
  ...(process.env.CAPACITOR_SERVER_URL ? {
    server: { url: process.env.CAPACITOR_SERVER_URL, cleartext: false }
  } : {}),
  ios: {
    contentInset: "always",
    preferredContentMode: "mobile"
  },
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_stat_finok",
      iconColor: "#6d5dfc"
    }
  }
};

export default config;
