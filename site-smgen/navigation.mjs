/** @file Preserve reader navigation and load the search index on demand. */
const base = globalThis.document.documentElement.dataset.siteBase;
const sidebar = globalThis.document.querySelector('.docs-sidebar');
if(sidebar)
{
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
}

const panel = globalThis.document.querySelector('.site-header .doc-search');
if(panel)
{
	const input = panel.querySelector('input');
	const results = panel.querySelector('.search-results');
	panel.hidden = false;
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
		results.hidden = false;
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
	input.addEventListener('focus', () => {
		globalThis.document.querySelector('.mobile-navigation').open = false;
		results.hidden = false;
	});
	input.addEventListener('click', () => { results.hidden = false; });
	const dismiss = event => {
		if(!panel.contains(event.target)) results.hidden = true;
	};
	globalThis.document.addEventListener('pointerdown', dismiss);
	globalThis.document.addEventListener('focusin', dismiss);
	panel.addEventListener('keydown', event => {
		if(event.key === 'Escape')
		{
			event.preventDefault();
			input.focus();
			results.hidden = true;
		}
		if(event.key === 'Enter' && event.target === input && !results.hidden)
			results.querySelector('a')?.click();
		if(event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		event.preventDefault();
		results.hidden = false;
		const items = [input, ...results.querySelectorAll('a, button')];
		const next = items.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1);
		items.at(next % items.length).focus();
	});
}
