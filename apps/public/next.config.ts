import type { NextConfig } from "next";

const apiTarget = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(
  /\/+$/,
  ""
);

const nextConfig: NextConfig = {
  transpilePackages: ["@irsspl/ui", "@irsspl/shared"],
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiTarget}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
