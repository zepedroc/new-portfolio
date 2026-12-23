/**
 * Where the site is published, for the addresses that must be given whole: the picture a shared
 * link shows, the sitemap, and where robots.txt says the sitemap is.
 *
 * Vercel names the project's production domain when it builds the site, so a new domain needs no
 * change here. Anywhere else there is no telling, and the local server stands in.
 */
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const SITE_URL = productionHost ? `https://${productionHost}` : 'http://localhost:3000';

/** Where the source of the site is, for whoever asks how it was made. */
export const SOURCE_URL = 'https://github.com/zepedroc/new-portfolio';
