import type { NextConfig } from "next";

// Hospedagem com site e API em domínios diferentes: o site repassa /v1 à API.
const apiProxyUrl = process.env["API_PROXY_URL"]?.replace(/\/$/, "");

const nextConfig: NextConfig = {
  ...(apiProxyUrl && {
    env: { NEXT_PUBLIC_API_URL: "" },
    async rewrites() {
      return [{ source: "/v1/:path*", destination: `${apiProxyUrl}/v1/:path*` }];
    },
  }),
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
