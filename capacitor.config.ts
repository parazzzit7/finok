import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.finok.mobile",
  appName: "FinOK",
  webDir: "out",
  server: {
    url: "https://money-ok-clone.vercel.app",
    cleartext: false
  },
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
