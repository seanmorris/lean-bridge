/** @file Attach a single interactive workbench to its static HTML. */
import { createElement, useEffect } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { loadWorkbench } from './workbenches.mjs';
import { StaticSources } from '../site/app/components/DemoSources';
import { preloadAfterPaint } from './preload.mjs';

const element = globalThis.document.querySelector('[data-workbench]');
const cancelPreload = preloadAfterPaint();
loadWorkbench(element.dataset.workbench).then(({ default: Workbench }) => {
	cancelPreload();
	const Demo = () => {
		useEffect(() => { globalThis.performance.mark('site-ready'); }, []);
		return createElement(Workbench);
	};
	// Reuse the escaped text already in the page instead of shipping a second
	// copy of the sources in a JS bundle or an embedded JSON payload.
	const text = selector => element.querySelector(selector).textContent;
	// A library demo quotes its upstream theorem in the page and has no proof file to restore.
	const proof = element.querySelector('[data-proof-module]')?.dataset.proofModule;
	const sources = {
		files: proof ? { [proof]: text('#proof-code') } : {}
		, facts: {
			name: text('#use-it [data-package-name]')
			, receipt: text('.usage-receipt code')
			, example: text('[aria-label="Example caller"]')
			, types: text('[aria-label="All generated TypeScript declarations"]')
			, core: Array.from(element.querySelectorAll('.usage-lean .line-source'), node => node.textContent).join('\n')
		}
	};
	const root = hydrateRoot(element, createElement(StaticSources.Provider, { value: sources }, createElement(Demo)));
	globalThis.addEventListener('pagehide', event => {
		if(!event.persisted) root.unmount();
	});
}).catch(error => {
	console.error(error);
	const status = globalThis.document.createElement('p');
	status.setAttribute('role', 'alert');
	status.textContent = 'The interactive demo could not load. Reload the page to try again.';
	element.prepend(status);
});
