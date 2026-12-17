import { defineConfig } from 'vite';

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  build: {
    // @dimforge/rapier3d-compat embeds its WASM as base64, so the bundle is
    // legitimately ~2.6 MB (~0.9 MB gzipped).
    chunkSizeWarningLimit: 3000,
  },

  plugins: [cloudflare()]
});
