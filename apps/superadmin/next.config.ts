import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/sw.js", headers: [
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
      ] },
      { source: "/manifest.webmanifest", headers: [
        { key: "Content-Type", value: "application/manifest+json" },
        { key: "Cache-Control", value: "no-cache" },
      ] },
    ];
  },
  transpilePackages: ["@irsspl/ui", "@irsspl/shared"],
};

export default nextConfig;
