import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Output standalone pour faciliter le déploiement sur serveur
  output: "standalone",

  // Compression activée
  compress: true,

  // Optimisation des images
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
    formats: ["image/avif", "image/webp"],
  },

  // Headers de sécurité
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options",          value: "DENY" },
          { key: "X-Content-Type-Options",   value: "nosniff" },
          { key: "Referrer-Policy",           value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy",        value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },

  // Ignorer les erreurs ESLint au build (production)
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Ignorer les erreurs TypeScript au build si nécessaire
  typescript: {
    ignoreBuildErrors: false,
  },
};

export default nextConfig;
