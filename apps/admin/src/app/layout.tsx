import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "IRSSPL Central Admin Portal",
  description: "Foundation ready for Step 3 Auth and Step 5 Central Admin Portal (atomic task queue, verifications, academy ops, events, results).",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
