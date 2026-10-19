import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  // A separate package-lock.json exists in the user home directory. Without
  // an explicit tracing root, Next.js treats the whole home directory as the
  // workspace and can stall while starting the local development server.
  outputFileTracingRoot: path.join(__dirname),
  async rewrites() {
    const apiBaseUrl = (process.env.NEXT_PUBLIC_PFM_API_URL || process.env.NEXT_PUBLIC_PFM_API_BASE_URL || '')
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api\/v1$/i, '');

    return {
      // Keep large multipart uploads outside the Vercel Function request-body limit.
      beforeFiles: apiBaseUrl ? [
        {
          source: '/api/v1/result-imports',
          has: [{ type: 'header', key: 'content-type', value: 'multipart/form-data.*' }],
          destination: `${apiBaseUrl}/api/v1/result-imports`,
        },
        {
          source: '/api/v1/feedback-forms/:formId/files',
          destination: `${apiBaseUrl}/api/v1/feedback-forms/:formId/files`,
        },
        {
          source: '/api/v1/lab-meetings/files',
          has: [{ type: 'header', key: 'content-type', value: 'multipart/form-data.*' }],
          destination: `${apiBaseUrl}/api/v1/lab-meetings/files`,
        },
      ] : [],
      afterFiles: [],
      fallback: [],
    };
  },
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
