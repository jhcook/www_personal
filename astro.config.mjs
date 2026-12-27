import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  output: 'server',
  adapter: cloudflare({
    platformProxy: {
      enabled: true,
      remoteBindings: process.env.CLOUDFLARE_REMOTE_BINDINGS === 'true',
    },
    imageService: 'passthrough',
  }),
});
