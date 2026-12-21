/** @file Render the initial demo without starting Wasm. */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { loadWorkbench } from './workbenches.mjs';
import { StaticSources } from '../site/app/components/DemoSources';

/**
 * Return the initial workbench markup.
 *
 * @param slug - Registered demo.
 * @param sources - Walkthrough and proof text from the staged artifacts.
 */
export async function render(slug, sources)
{
	const { default: Workbench } = await loadWorkbench(slug);
	return renderToString(createElement(StaticSources.Provider, { value: sources }, createElement(Workbench)));
}
