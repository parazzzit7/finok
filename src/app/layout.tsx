import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { IPhoneInstallGuide } from "@/components/IPhoneInstallGuide";
import { VisualViewportMetrics } from "@/components/VisualViewportMetrics";
import { ModalScrollLock } from "@/components/MobileSheet";

export const metadata: Metadata = {
  title: "FinOK — личные финансы",
  description: "Учёт доходов, расходов, счетов и бюджетов",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FinOK"
  },
  applicationName: "FinOK",
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/icon-512.png", sizes: "512x512", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#f5f6fa"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body><ServiceWorkerRegistration /><VisualViewportMetrics/><ModalScrollLock/><IPhoneInstallGuide />{children}</body>
    </html>
  );
}
