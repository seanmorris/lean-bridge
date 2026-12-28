/**
 * The public address of the published site. The Pages workflow builds with
 * this base, and canonical links, the sitemap, and social cards use this
 * origin. Change the address here and nowhere else.
 *
 * `node site/deployment-env.mjs` prints the matching build setting.
 *
 * @file
 */

/** Scheme and host that serve the site, without a trailing slash. */
export const siteOrigin = "https://seanmorris.github.io";

/** Path under the origin where the site starts, with both slashes. */
export const siteBase = "/lean-bridge/";
