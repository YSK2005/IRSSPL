import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "IRSSPL Coach Portal",
  description: "Foundation ready for Step 3 Auth and Step 5 Coach Portal (assignments, attendance, stopwatch timing, trials, event coaching).",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
