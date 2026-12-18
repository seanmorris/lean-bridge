/** @file Attach a single interactive workbench to its static HTML. */
import { createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { loadWorkbench } from './workbenches.mjs';

const element = globalThis.document.querySelector('[data-workbench]');
loadWorkbench(element.dataset.workbench).then(({ default: Workbench }) => {
	hydrateRoot(element, createElement(Workbench));
}).catch(error => {
	console.error(error);
	const status = globalThis.document.createElement('p');
	status.setAttribute('role', 'alert');
	status.textContent = 'The interactive demo could not load. Reload the page to try again.';
	element.prepend(status);
});
