import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/lib/site-url';

/** The pages of the book, in reading order. Keep in step with `PAGES` in the page-turn context. */
const PATHS = ['/', '/experience', '/side-missions', '/chat', '/contact'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((path) => ({ url: new URL(path, SITE_URL).href, priority: path === '/' ? 1 : 0.8 }));
}
