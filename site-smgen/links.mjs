/** @file SMGen-style hover prefetch and early activation for internal page links. */
const { document, location, navigator } = globalThis;
const base = document.documentElement.dataset.siteBase;
const prefetched = new Set();
const viewer = document.querySelector('.image-viewer');
if(viewer?.showModal)
{
	const frame = viewer.querySelector('div');
	const zoom = viewer.querySelector('[aria-pressed]');
	zoom.onclick = () => zoom.setAttribute('aria-pressed', String(zoom.getAttribute('aria-pressed') !== 'true'));
	let opener;
	document.addEventListener('click', event => {
		const link = event.target.closest?.('a[data-lightbox]');
		if(!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey
			|| event.metaKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		opener = link;
		const image = new globalThis.Image();
		image.alt = link.querySelector('img').alt;
		image.src = link.href;
		frame.replaceChildren(image);
		viewer.showModal();
	});
	viewer.addEventListener('click', event => {
		if(event.target === viewer) viewer.close();
	});
	viewer.addEventListener('close', () => {
		zoom.setAttribute('aria-pressed', 'false');
		frame.replaceChildren();
		opener.focus({ preventScroll: true });
	});
}
let timer;
let pressed;

/** Mark the browser's fragment target without changing scroll, focus or history. */
function flicker()
{
	const target = document.querySelector(':target');
	if(!target || target.classList.contains('flickering')) return;
	target.classList.add('flickering');
	setTimeout(() => target.classList.remove('flickering'), 200);
}
globalThis.addEventListener('pageshow', flicker);
globalThis.addEventListener('hashchange', flicker);
// Re-activating the current fragment doesn't fire hashchange.
document.addEventListener('click', event => {
	if(!location.hash || event.defaultPrevented || event.button !== 0
		|| event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
	const link = event.target.closest?.('a[href]');
	if(link?.href === location.href && !link.target && !link.hasAttribute('download')) flicker();
});

/**
 * Leave browser shortcuts, files and in-page anchors alone.
 *
 * @param event - Delegated mouse event, possibly on a child of a link.
 */
function pageLink(event)
{
	if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
		|| event.sourceCapabilities?.firesTouchEvents) return;
	const link = event.target.closest?.('a[href]');
	if(!link || link.target || link.hasAttribute('download') || link.isContentEditable) return;
	if(link.origin !== location.origin || !/^https?:$/.test(link.protocol)) return;
	if(!link.pathname.startsWith(base) || !/(?:\/|\.html)$/.test(link.pathname)) return;
	if(link.pathname === location.pathname && link.search === location.search) return;
	return link;
}

document.addEventListener('mouseover', event => {
	const link = pageLink(event);
	if(!link || link.contains(event.relatedTarget)) return;
	clearTimeout(timer);
	const href = link.href.split('#')[0];
	if(prefetched.has(href)) return;
	timer = setTimeout(() => {
		const connection = navigator.connection;
		if(connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType)) return;
		if(!link.isConnected || link.href.split('#')[0] !== href) return;
		prefetched.add(href);
		const hint = document.createElement('link');
		hint.rel = 'prefetch';
		hint.as = 'document';
		hint.href = href;
		document.head.append(hint);
	}, 75);
});

document.addEventListener('mouseout', event => {
	const link = event.target.closest?.('a[href]');
	if(link && !link.contains(event.relatedTarget)) clearTimeout(timer);
});

document.addEventListener('mousedown', event => {
	clearTimeout(timer);
	pressed = undefined;
	if(event.button !== 0) return;
	const link = pageLink(event);
	if(!link) return;
	event.preventDefault();
	pressed = link;
	link.click();
});

// A mouse release can deliver a second click before navigation commits.
// Keyboard and programmatic activation (including the click above) have detail 0.
document.addEventListener('click', event => {
	if(!event.detail || !pressed || !pressed.contains(event.target)) return;
	pressed = undefined;
	event.preventDefault();
	event.stopImmediatePropagation();
}, true);

document.addEventListener('mouseup', () => {
	const released = pressed;
	if(released) setTimeout(() => {
		if(pressed === released) pressed = undefined;
	}, 0);
}, true);

const reset = () => {
	clearTimeout(timer);
	pressed = undefined;
};
globalThis.addEventListener('blur', reset);
globalThis.addEventListener('pagehide', reset);

if(!document.querySelector('[data-workbench]')) globalThis.performance.mark('site-ready');
