/** @file Preserve reader navigation and load the search index on demand. */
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
	let offset = globalThis.name.startsWith(key) ? Number(globalThis.name.slice(key.length)) || 0 : 0;
	if(globalThis.name.startsWith(key)) globalThis.name = '';
	const save = event => {
		if(!desktop.matches || sidebar.scrollHeight <= sidebar.clientHeight) return;
		offset = sidebar.scrollTop;
		try
		{ globalThis.sessionStorage.setItem(key, String(offset)); } catch
		{
			// Transfer only the offset to the next guide when storage is blocked.
			const link = event.target.closest?.('a');
			if(!globalThis.name && link?.origin === globalThis.location.origin
				&& link.pathname.startsWith(base + 'docs/') && !link.target
				&& !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey)
				globalThis.name = key + offset;
		}
	};
	const resize = () => {
		if(!desktop.matches && menu.contains(globalThis.document.activeElement)) menu.querySelector('summary').focus();
		menu.open = desktop.matches;
		if(menu.open)
		{
			try
			{ sidebar.scrollTop = Number(globalThis.sessionStorage.getItem(key)) || 0; } catch
			{ sidebar.scrollTop = offset; }
		}
	};
	menu.addEventListener('click', event => {
		const link = event.target.closest('a');
		if(desktop.matches || link?.href !== globalThis.location.href || event.metaKey || event.ctrlKey || event.shiftKey) return;
		event.preventDefault();
		menu.open = false;
		menu.querySelector('summary').focus();
	});
	globalThis.document.addEventListener('click', save);
	resize();
	desktop.addEventListener('change', resize);
	sidebar.addEventListener('scroll', save, { passive: true });
	globalThis.addEventListener('pagehide', save);

	let loading;
	/** Warm the reader and the binary index together, sharing one request with typing. */
	function loadSearch()
	{
		loading ??= Promise.all([
			import('./search.mjs')
			, fetch(base + 'search.bin').then(response => {
				if(!response.ok) throw new Error('Index unavailable');
				return response.arrayBuffer();
			})
		]).then(([reader, bytes]) => reader.openSearch(bytes)).catch(error => {
			loading = undefined;
			throw error;
		});
		return loading;
	}
	let revision = 0;
	/** Rank results for the current search term. */
	async function search()
	{
		const current = ++revision;
		results.replaceChildren();
		if(!input.value.trim()) return;
		try
		{
			results.textContent = 'Loading index…';
			const rank = await loadSearch();
			if(current !== revision) return;
			const matches = rank(input.value);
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
			if(current !== revision) return;
			const retry = globalThis.document.createElement('button');
			retry.textContent = 'Retry search';
			retry.onclick = () => {
				input.focus();
				search();
			};
			results.replaceChildren('Search could not load. ', retry);
		}
	}
	input.addEventListener('focus', () => {
		if(!globalThis.navigator.connection?.saveData) loadSearch().catch(() => {});
	}, { once: true });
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
