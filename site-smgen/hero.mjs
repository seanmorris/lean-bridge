/** @file Enhance the static bridge only when a pointer can turn it. */
const figure = globalThis.document.querySelector('[data-hero-model]');
const start = event => {
	if(event.pointerType === 'touch' || !figure.clientWidth
		|| globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
		|| figure.getBoundingClientRect().bottom <= 0) return;
	globalThis.removeEventListener('pointermove', start);
	import('./hero-model.mjs').then(({ mountHeroModel }) => mountHeroModel(figure, event))
		.catch(error => globalThis.console.warn(error));
};
globalThis.addEventListener('pointermove', start, { passive: true });
