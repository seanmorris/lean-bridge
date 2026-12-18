/** @file Serve the generated files with their native text, XML and image types. */
import { preview } from 'vite';

/**
 * Serve only the assembled site without a single-page fallback.
 *
 * @param base - Public prefix in the build identity.
 * @param port - Optional fixed preview port.
 */
export async function startPreview(base, port = 0)
{
	const server = await preview({
		root: import.meta.dirname, base, configFile: false, appType: 'mpa'
		, preview: { host: '127.0.0.1', port, strictPort: true }
	});
	return { url: server.resolvedUrls.local[0], close: () => server.close() };
}
