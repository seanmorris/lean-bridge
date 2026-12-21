/** @file Start a DOM workbench directly from the server-rendered controls. */
import { mountSession } from '../site/app/components/workbench-session';
import { preloadAfterPaint } from './preload.mjs';

const { document } = globalThis;
const host = document.querySelector('[data-controller-base]');
const base = host.dataset.controllerBase;
const original = host.cloneNode(true);
const cancelPreload = preloadAfterPaint();
let attempt = 0;

/**
 * Keep the same retry and history behavior as a React workbench.
 *
 * @param element - Fresh controller markup for this attempt.
 */
function start(element)
{
	// A rejected runtime call can also reject the enclosing mount promise.
	let failed = false;
	const dispose = mountSession(element, base, attempt, error => {
		if(failed) return;
		failed = true;
		const message = document.createElement('div');
		message.className = 'workbench-error';
		message.setAttribute('role', 'alert');
		const reason = document.createElement('p');
		reason.textContent = 'Could not load the Lean workbench: ' + (error?.message ?? error);
		const retry = document.createElement('button');
		retry.type = 'button';
		retry.textContent = 'Retry workbench';
		retry.onclick = () => {
			globalThis.removeEventListener('pagehide', leave);
			dispose();
			message.remove();
			const fresh = original.cloneNode(true);
			element.replaceWith(fresh);
			attempt++;
			start(fresh);
		};
		message.append(reason, retry);
		element.before(message);
	}, cancelPreload);
	const leave = event => {
		if(!event.persisted) dispose();
	};
	globalThis.addEventListener('pagehide', leave);
}
start(host);
globalThis.performance.mark('site-ready');

const proof = document.querySelector('[data-proof-config]');
let observer;
let root;
let disposed = false;
/** Load React as the proof approaches, before its own source verification starts. */
async function loadProof()
{
	observer?.disconnect();
	try
	{
		const { attachProof } = await import('./proof.mjs');
		if(!disposed) root = attachProof(proof, base);
	}
	catch(error)
	{
		console.error(error);
		const message = document.createElement('p');
		message.setAttribute('role', 'alert');
		message.textContent = 'The interactive proof could not load. Reload the page to try again.';
		proof.prepend(message);
	}
}
if(globalThis.IntersectionObserver)
{
	observer = new globalThis.IntersectionObserver(entries => {
		if(entries.some(entry => entry.isIntersecting)) void loadProof();
	}, { rootMargin: '700px 0px' });
	observer.observe(proof.querySelector('.proof-section'));
}
else void loadProof();
globalThis.addEventListener('pagehide', event => {
	if(event.persisted) return;
	disposed = true;
	observer?.disconnect();
	root?.unmount();
});
