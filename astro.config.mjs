import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
// SITE_URL is the production custom domain. Override at build time via env if needed:
//   SITE_URL=https://www.singaporeyouth.com npm run build
const site = process.env.SITE_URL || 'https://www.singaporeyouth.com';

export default defineConfig({
  site,
  // If deploying to a GitHub Pages *project* site (https://<user>.github.io/<repo>/),
  // set base: '/<repo>/' uncommented and rebuild. For a custom domain (apex/www) keep base: '/'.
  // base: '/syc-website/',
  base: '/',
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
  integrations: [
    sitemap({
      // V10: only the completed locales (en at the root, zh under /zh/) are indexable.
      // fr/ja/ko/ru still resolve through the localized English fallback page, but they are
      // noindex stubs and must stay out of the sitemap so search engines keep one canonical
      // URL per page.
      filter: (page) => !/\/(fr|ja|ko|ru)(\/|$)/.test(new URL(page).pathname),
    }),
  ],
});
