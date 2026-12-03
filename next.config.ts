import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// Server Action request body must fit all files of one submission plus multipart overhead.
// Same parsing and limits as uploadLimits() in src/lib/config.ts; a malformed value
// (e.g. "20MB") falls back to the default instead of producing an invalid limit.
const intEnv = (name: string, fallback: number, max: number) => {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(1, n)) : fallback;
};
const maxUploadMb = intEnv("MAX_UPLOAD_MB", 20, 50);
const maxFiles = intEnv("MAX_FILES_PER_SUBMISSION", 5, 20);
const bodySizeLimit = `${Math.ceil(maxUploadMb * maxFiles + 1)}mb` as const;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["mammoth", "unpdf", "pg"],
  experimental: {
    serverActions: { bodySizeLimit: bodySizeLimit as `${number}mb` },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
