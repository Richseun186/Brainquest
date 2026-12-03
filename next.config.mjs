import withPWAInit from "next-pwa";

const isDev = process.env.NODE_ENV === "development";

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  skipWaiting: true,
  disable: isDev,
  buildExcludes: [/app-build-manifest\.json$/],
  // App pages and API calls must always come from the network. Without this,
  // an installed PWA can keep serving a cached copy of a page after a deploy
  // (e.g. the old email magic-link sign-in), so users never see the update.
  // Static assets are still precached by the service worker for speed.
  runtimeCaching: [
    {
      urlPattern: ({ request, url }) =>
        request.mode === "navigate" || url.pathname.startsWith("/api/"),
      handler: "NetworkOnly",
    },
  ],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Type-checking is covered by `npm run typecheck`; linting is not required for
  // a deterministic production build.
  eslint: { ignoreDuringBuilds: true },
  images: {
    // Supabase Storage + legacy Vercel Blob URLs during asset migration.
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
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
