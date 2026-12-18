/** @file Attach a single interactive workbench to its static HTML. */
import { createElement, useEffect } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { loadWorkbench } from './workbenches.mjs';

const element = globalThis.document.querySelector('[data-workbench]');
loadWorkbench(element.dataset.workbench).then(({ default: Workbench }) => {
	const Demo = () => {
		useEffect(() => { globalThis.performance.mark('site-ready'); }, []);
		return createElement(Workbench);
	};
	const root = hydrateRoot(element, createElement(Demo));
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
