import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "IRSSPL Student & Parent Portal",
  description: "Foundation ready for Step 3 Auth and Step 5 Student/Parent Portal (profiles, guardian child switcher, membership, training, competitions).",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
