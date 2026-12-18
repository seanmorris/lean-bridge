/** @file Render the initial demo without starting Wasm. */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { loadWorkbench } from './workbenches.mjs';

/**
 * Return the initial workbench markup.
 *
 * @param slug - Registered demo.
 */
export async function render(slug)
{
	const { default: Workbench } = await loadWorkbench(slug);
	return renderToString(createElement(Workbench));
}
