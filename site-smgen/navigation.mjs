/** @file Preserve reader navigation and load the search index on demand. */
import { searchDocumentation } from './search.mjs';

const base = globalThis.document.documentElement.dataset.siteBase;
const sidebar = globalThis.document.querySelector('.docs-sidebar');
if(sidebar)
{
	// Reveal the search row before restoring the offset. Otherwise scroll
	// anchoring adds the height of the newly visible row on every navigation.
	const input = sidebar.querySelector('input');
	const results = sidebar.querySelector('.search-results');
	input.parentElement.hidden = false;
	const menu = sidebar.querySelector('details');
	const desktop = globalThis.matchMedia('(min-width: 761px)');
	const key = 'lean-bridge:docs-sidebar-scroll:' + base;
	const save = () => {
		if(!desktop.matches || sidebar.scrollHeight <= sidebar.clientHeight) return;
		try
		{ globalThis.sessionStorage.setItem(key, String(sidebar.scrollTop)); } catch { /* Storage disabled. */ }
	};
	const resize = () => {
		menu.open = desktop.matches;
		if(menu.open)
		{
			try
			{ sidebar.scrollTop = Number(globalThis.sessionStorage.getItem(key)) || 0; } catch { /* Storage disabled. */ }
		}
	};
	resize();
	desktop.addEventListener('change', resize);
	sidebar.addEventListener('scroll', save, { passive: true });
	globalThis.addEventListener('pagehide', save);

	let index;
	/** Rank results for the current search term. */
	async function search()
	{
		results.replaceChildren();
		if(!input.value.trim()) return;
		try
		{
			index ??= fetch(base + 'search-index.json').then(response => {
				if(!response.ok) throw new Error('Index unavailable');
				return response.json();
			});
			const query = input.value;
			const matches = searchDocumentation(await index, query);
			if(query !== input.value) return;
			const list = globalThis.document.createElement('ul');
			for(const page of matches)
			{
				const item = globalThis.document.createElement('li');
				const link = globalThis.document.createElement('a');
				link.href = base + page.route.slice(1);
				link.textContent = page.title;
				const group = globalThis.document.createElement('small');
				group.textContent = page.group;
				link.append(group);
				item.append(link);
				list.append(item);
			}
			results.replaceChildren(matches.length ? list : 'No matching pages.');
		} catch
		{
			index = undefined;
			const retry = globalThis.document.createElement('button');
			retry.textContent = 'Retry search';
			retry.onclick = search;
			results.replaceChildren('Search could not load. ', retry);
		}
	}
	input.addEventListener('input', search);
}

const gallery = globalThis.document.querySelector('.gallery-search');
if(gallery)
{
	gallery.hidden = false;
	const cards = Array.from(globalThis.document.querySelectorAll('.demo-card'));
	gallery.querySelector('input').addEventListener('input', event => {
		const query = event.target.value.trim().toLowerCase();
		for(const card of cards) card.hidden = !card.textContent.toLowerCase().includes(query);
		globalThis.document.querySelector('.empty-gallery').hidden = cards.some(card => !card.hidden);
	});
}
