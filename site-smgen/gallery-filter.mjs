/** @file Filter the demo gallery by typed text, by group, and by generated packages. */
const tools = globalThis.document.querySelector('.gallery-tools');
const cards = Array.from(globalThis.document.querySelectorAll('.demo-card'));
const groups = Array.from(globalThis.document.querySelectorAll('.demo-group'));
const filters = Array.from(tools.querySelectorAll('[data-filter]'));
const input = tools.querySelector('input');
let filter = '';

/**
 * Decide whether a card belongs to the chosen filter.
 *
 * @param card - Gallery card element.
 */
function kept(card)
{
	if(!filter) return true;
	return filter === 'package' ? 'package' in card.dataset : card.dataset.group === filter;
}

/** Show the cards that match both the typed text and the chosen filter. */
function refresh()
{
	const query = input.value.trim().toLowerCase();
	for(const card of cards)
	{
		const text = (card.textContent + ' ' + card.dataset.search).toLowerCase();
		card.hidden = !kept(card) || !text.includes(query);
	}
	for(const group of groups) group.hidden = !group.querySelector('.demo-card:not([hidden])');
	globalThis.document.querySelector('.empty-gallery').hidden = cards.some(card => !card.hidden);
}

/**
 * Apply one filter button and mark it as the pressed one.
 *
 * @param button - Filter button that was activated.
 */
function choose(button)
{
	filter = button.dataset.filter;
	for(const other of filters) other.setAttribute('aria-pressed', String(other === button));
	refresh();
}

// The controls stay hidden without JavaScript, where every card is listed.
tools.hidden = false;
input.addEventListener('input', refresh);
for(const button of filters) button.addEventListener('click', () => choose(button));
