import path from 'node:path';

/** @type {import('next').NextConfig} */
export default {
  serverExternalPackages: ['@prisma/client'],
  webpack(config) {
    config.resolve.alias['@'] = path.join(import.meta.dirname, 'src');
    return config;
  },
};
