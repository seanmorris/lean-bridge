/** @file Choose link targets for the static site and the React preview. */

/**
 * Keep local pages in place. Inspect only the final path segment so query
 * strings, fragment names, and dotted directory names never trigger a tab.
 *
 * @param {string} href - Rewritten link destination.
 * @param {string} origin - Public site origin.
 */
export function opensNewTab(href, origin)
{
	const url = new URL(href, origin);
	if(!/^https?:$/u.test(url.protocol)) return false;
	if(url.origin !== origin) return true;
	return /\.[^./]+$/u.test(url.pathname) && !/\.html?$/iu.test(url.pathname);
}
