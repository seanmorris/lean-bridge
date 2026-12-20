/**
 * Load a generated demo package on demand.
 *
 * @file
 */

/**
 * Share concurrent and successful loads. Browsers cache rejected top-level
 * awaits, so only a new caller after failure needs a fresh module URL.
 *
 * @param file - Relative path to the installed package.
 * @param base - URL of the calling adapter.
 */
export function packageLoader(file, base)
{
	let pending;
	let attempt = 0;
	return () => {
		if(pending) return pending;
		const url = new URL(file, base);
		if(attempt) url.searchParams.set("retry", String(attempt));
		pending = import(url.href).catch(error => {
			pending = undefined;
			attempt++;
			throw error;
		});
		return pending;
	};
}
