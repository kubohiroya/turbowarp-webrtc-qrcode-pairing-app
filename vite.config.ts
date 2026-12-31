import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const page = (path: string): string =>
  fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: [
        'index.html',
        'rear/index.html',
        'face/index.html',
        'plus/index.html',
        'plus/a/index.html',
        'plus/face/index.html',
      ].map(page),
    },
  },
  test: {
    server: {
      deps: {
        // The app uses the TypeScript sources of the extension, which Node.js does not run from there.
        inline: ['@kubohiroya/turbowarp-webrtc-qrcode-pairing'],
      },
    },
  },
});
