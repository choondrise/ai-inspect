import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: {
    __SUPPORT__: JSON.stringify({
      email: 'support@example.invalid',
      privacyUrl: 'https://example.invalid/privacy',
    }),
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version),
  },
  build: {
    modulePreload: { polyfill: false },
  },
});
