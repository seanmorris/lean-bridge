/** @file Capture the homepage call tip from a locally installed package. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { preview } from 'vite';
import { openBrowser } from './browser.mjs';

const modules = resolve(process.argv[2]);
const read = path => readFile(join(modules, path), 'utf8');
const name = '@lean-bridge/dijkstra';
assert.equal(JSON.parse(await read(name + '/package.json')).name, name);
assert.equal(JSON.parse(await read('monaco-editor/package.json')).version, '0.52.2');
const types = await read(name + '/index.d.ts');
const code = [
	'import { prepare } from "' + name + '";'
	, "const offsets = [0, 2, 3, 3];  // Start of each node's edge list"
	, 'const targets = [1, 2, 2];     // Where each edge leads'
	, 'const weights = [1, 5, 2];     // What each edge costs'
	, ''
	, 'const graph = prepare(offsets, targets, weights);'
].join('\n');

const server = await preview({
	configFile: false, build: { outDir: join(modules, 'monaco-editor/min') }
	, preview: { host: '127.0.0.1', port: 0 }
});
const browser = await openBrowser();
try
{
	const page = await browser.newPage({ viewport: { width: 690, height: 348 }, deviceScaleFactor: 2 });
	const url = server.resolvedUrls.local[0];
	await page.route(url, route => route.fulfill({
		contentType: 'text/html'
		, body: '<body style="margin:0"><div style="height:100vh"></div><script src="/vs/loader.js"></script>'
	}));
	await page.goto(url);
	// Give long signatures the full width below the call instead of covering its arguments.
	await page.addStyleTag({ content: `
		.monaco-editor .parameter-hints-widget {
			top: 152px !important; left: 63px !important;
			max-width: 612px !important; width: 612px !important;
		}
		.monaco-editor .parameter-hints-widget > .phwrapper { max-width: 100% !important }
		.monaco-editor .decorationsOverviewRuler { display:none }
	` });
	await page.evaluate(async ({ code, name, types }) => {
		globalThis.require.config({ paths: { vs: globalThis.location.origin + '/vs' } });
		await new Promise(resolve => globalThis.require(['vs/editor/editor.main'], resolve));
		const { editor, languages, Uri } = globalThis.monaco;
		const ts = languages.typescript;
		ts.typescriptDefaults.setCompilerOptions({
			moduleResolution: ts.ModuleResolutionKind.NodeJs
			, target: ts.ScriptTarget.ESNext
			, strict: true
		});
		ts.typescriptDefaults.addExtraLib(types, 'file:///node_modules/' + name + '/index.d.ts');
		const model = editor.createModel(code, 'typescript', Uri.parse('file:///example.ts'));
		const instance = editor.create(globalThis.document.querySelector('div'), {
			model, fontFamily: 'DejaVu Sans Mono', fontSize: 16, lineHeight: 22
			, minimap: { enabled: false }, lineNumbers: 'off', folding: false
			, glyphMargin: false, lineDecorationsWidth: 20, padding: { top: 20 }
			, renderLineHighlight: 'none', matchBrackets: 'never'
			, bracketPairColorization: { enabled: false }
			, scrollbar: { vertical: 'hidden', horizontal: 'hidden', verticalScrollbarSize: 0 }
		});
		const worker = await (await ts.getTypeScriptWorker())(model.uri);
		const errors = await worker.getSemanticDiagnostics(model.uri.toString());
		if(errors.length) throw Error(errors[0].messageText);
		instance.setPosition({ lineNumber: 6, column: model.getLineContent(6).indexOf('weights') + 1 });
		instance.trigger('capture', 'editor.action.triggerParameterHints', {});
	}, { name, code, types });
	const hint = page.locator('.parameter-hints-widget');
	await hint.getByText(/Prepare a graph once/).waitFor({ timeout: 15000 });
	assert.match(await hint.locator('.parameter.active').innerText(), /weights/);
	for(const light of [false, true])
	{
		await page.evaluate(light => {
			const { editor } = globalThis.monaco;
			const fg = light ? '#1c2a3f' : '#e6edf3';
			const accent = light ? '#0a63a3' : '#72d8ff';
			editor.defineTheme('bridge', {
				base: light ? 'vs' : 'vs-dark', inherit: true
				, rules: [
					{ token: 'keyword', foreground: light ? '7143c2' : 'd2a8ff' }
					, { token: 'string', foreground: light ? '0a3069' : 'a5d6ff' }
					, { token: 'number', foreground: light ? '0a7448' : 'adf7b6' }
					, { token: 'comment', foreground: light ? '5e6c7d' : '9eb2c9' }
				]
				, colors: {
					'editor.background': light ? '#ffffff' : '#0d1117'
					, 'editor.foreground': fg
					, 'editorHoverWidget.background': light ? '#f5f7fb' : '#101d31'
					, 'editorHoverWidget.foreground': fg
					, 'editorHoverWidget.border': light ? '#cad5e0' : '#304358'
					, 'editorHoverWidget.highlightForeground': accent
					, 'textLink.foreground': accent
				}
			});
			editor.setTheme('bridge');
		}, light);
		const { y, height } = await hint.boundingBox();
		assert(y >= 152 && y + height <= 348, 'Signature help must fit below the call: ' + y + ' + ' + height);
		const file = light ? 'dijkstra-tooltip-light.png' : 'dijkstra-tooltip.png';
		await page.screenshot({ path: join(import.meta.dirname, file), animations: 'disabled' });
	}
} finally
{
	await browser.close();
	await server.close();
}
