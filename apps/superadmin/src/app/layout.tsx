import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "IRSSPL Super Admin Portal",
  description: "Foundation ready for Step 3 Auth and Step 5 Super Admin Portal (academies, Admin permissions, fee rules, rulebooks, audit).",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
