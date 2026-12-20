/**
 * Load a generated demo package on demand.
 *
 * @file
 */

// A workbench can retry the adapter itself under a fresh URL. Keep the
// package's failure count and successful instance across those imports.
const loaders = new Map();

/**
 * Share concurrent and successful loads. Browsers cache rejected top-level
 * awaits, so only a new caller after failure needs a fresh module URL.
 *
 * @param file - Relative path to the installed package.
 * @param base - URL of the calling adapter.
 */
export function packageLoader(file, base)
{
	const url = new URL(file, base);
	const key = url.href;
	if(loaders.has(key)) return loaders.get(key);
	let pending;
	let attempt = 0;
	const load = () => {
		if(pending) return pending;
		if(attempt) url.searchParams.set("retry", String(attempt));
		pending = import(url.href).catch(error => {
			pending = undefined;
			attempt++;
			throw error;
		});
		return pending;
	};
	loaders.set(key, load);
	return load;
}
