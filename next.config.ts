import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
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
};

export default nextConfig;
