import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Next.js would otherwise print PANs passed to server functions in the terminal.
  logging: { serverFunctions: false },
  turbopack: { root: import.meta.dirname },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Strict-Transport-Security", value: "max-age=31536000" }, // browsers ignore it on http
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};
export default config;
