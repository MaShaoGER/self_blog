import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const sharpRuntimeFiles = [
  "./node_modules/sharp/**/*",
  "./node_modules/@img/**/*",
  // pnpm keeps optional native packages here rather than in top-level @img.
  "./node_modules/.pnpm/@img+sharp-*/node_modules/@img/**/*",
];

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image.
  output: "standalone",
  poweredByHeader: false,
  // Allow HMR when the dev server is opened via 127.0.0.1 instead of localhost.
  allowedDevOrigins: ["127.0.0.1"],
  // sharp ships native binaries; keep it out of the server bundle.
  serverExternalPackages: ["sharp"],
  // ...but trace them into the standalone output for routes that import lib/uploads.
  // Include companion DLLs / shared libraries that native-module tracing can miss.
  outputFileTracingIncludes: {
    "/api/share/*": [
      "./assets/share/*", "./scripts/share-card.mjs", "./node_modules/next/og.js",
      "./node_modules/next/dist/server/og/image-response.js",
      "./node_modules/next/dist/compiled/@vercel/og/**/*",
    ],
    "/api/upload": sharpRuntimeFiles,
    "/uploads/*": sharpRuntimeFiles,
    "/admin/media": sharpRuntimeFiles,
  },
  experimental: {
    serverActions: {
      // Post bodies are sent through a Server Action; images go via /api/upload.
      bodySizeLimit: "4mb",
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/api/resources/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
