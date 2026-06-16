import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  eslint: {
    // Lint is tracked as a separate baseline gate during this refactoring.
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
    unoptimized: false,
  },
  // Turbopack settings for Next.js 15.
  experimental: {
    // Add experimental options here only when the project requires them.
  },
  // Legacy CDN image path prefix.
  env: {
    CDN_IMG_PREFIX: process.env.CDN_IMG_PREFIX || '',
  },
};

export default nextConfig;
