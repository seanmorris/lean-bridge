/** @file Serve the generated files with their native text, XML and image types. */
import { readFile } from 'node:fs/promises';
import { preview } from 'vite';

/**
 * Serve only the assembled site without a single-page fallback.
 *
 * @param base - Public prefix in the build identity.
 * @param port - Optional fixed preview port.
 * @param output - Checked deployment directory.
 */
export async function startPreview(base, port = 0, output = import.meta.dirname + '/dist')
{
	const { staticFiles } = JSON.parse(await readFile(output + '/build-identity.json'));
	const missing = await readFile(output + '/404.html');
	const server = await preview({
		root: import.meta.dirname, base, configFile: false, appType: 'mpa'
		, build: { outDir: output }
		, plugins: [{
			name: 'pages-not-found'
			, configurePreviewServer: server => () => server.middlewares.use((request, response, next) => {
				// Vite rewrites existing directories to index.html before this hook.
				const path = request.url.split('?')[0].slice(1);
				if(Object.hasOwn(staticFiles, path)) return next();
				response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
				response.end(missing);
			})
		}]
		, preview: { host: '127.0.0.1', port, strictPort: true }
	});
	return { url: server.resolvedUrls.local[0], close: () => server.close() };
}
