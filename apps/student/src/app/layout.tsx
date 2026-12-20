import type { Metadata, Viewport } from "next";
import { PwaControls } from "@irsspl/ui/src/pwa";
import type { ReactNode } from "react";
import "@irsspl/ui/src/league.css";

import "@irsspl/ui/src/responsive.css";

export const metadata: Metadata = {
  title: "IRSSPL Student & Parent Portal",
  description: "IRSSPL Student/Parent Portal for profiles, guardian child switcher, membership, training, competitions.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "IRSSPL" },
  icons: { icon: "/pwa/icon-192.png", apple: "/pwa/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#101012", width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800;900&family=Inter:wght@400;500;600;700;800&family=Manrope:wght@600;700;800&family=Rajdhani:wght@600;700&family=Space+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}<PwaControls /></body>
    </html>
  );
}
