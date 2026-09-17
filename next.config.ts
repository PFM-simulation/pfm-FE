import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  // A separate package-lock.json exists in the user home directory. Without
  // an explicit tracing root, Next.js treats the whole home directory as the
  // workspace and can stall while starting the local development server.
  outputFileTracingRoot: path.join(__dirname),
  async redirects() {
    return [
      {
        source: '/research/casting',
        destination: '/research/pfm',
        permanent: true,
      },
    ];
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
};

export default nextConfig;
