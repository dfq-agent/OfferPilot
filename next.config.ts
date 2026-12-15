import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@prisma/client', 'prisma', 'unpdf'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
