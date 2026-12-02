import withPWAInit from "next-pwa";

const isDev = process.env.NODE_ENV === "development";

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  skipWaiting: true,
  disable: isDev,
  // Cache-first for static assets, network-first for the app shell so a fresh
  // deploy is picked up quickly on low-end phones.
  buildExcludes: [/app-build-manifest\.json$/],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Type-checking is covered by `npm run typecheck`; linting is not required for
  // a deterministic production build on Vercel.
  eslint: { ignoreDuringBuilds: true },
  images: {
    // Vercel Blob + the inline illustration generator used at seed time.
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "core-normal.trae.ai" },
    ],
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
};

export default withPWA(nextConfig);
