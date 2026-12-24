/** @file Enhance the static bridge only when a pointer can turn it. */
const figure = globalThis.document.querySelector('[data-hero-model]');
const hero = figure.closest('.home-hero');
const start = event => {
	if(event.pointerType === 'touch' || event.target.closest('a') || !figure.clientWidth
		|| globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
		|| figure.getBoundingClientRect().bottom <= 0) return;
	hero.removeEventListener('pointermove', start);
	const controller = new AbortController();
	const { signal } = controller;
	const stop = () => controller.abort();
	globalThis.addEventListener('pagehide', stop, { signal });
	globalThis.addEventListener('click', e => {
		if(e.target.closest('a[href]:not([target])')) stop();
	}, { signal });
	import('./hero-model.mjs').then(m => !signal.aborted && m.mountHeroModel(figure, event, signal))
		.catch(error => { if(!signal.aborted) globalThis.console.warn(error); })
		.finally(() => {
			if(signal.aborted) hero.addEventListener('pointermove', start);
			stop();
		});
};
hero.addEventListener('pointermove', start);
