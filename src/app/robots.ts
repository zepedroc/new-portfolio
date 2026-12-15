import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/lib/site-url';

/** Every page is there to be read. The routes under /api only answer the site's own forms. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: new URL('/sitemap.xml', SITE_URL).href,
  };
}
