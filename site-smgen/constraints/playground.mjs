/** @file Exercise the generated checked-record package on demand. */
const examples = [
	{
		name: 'Journal', call: 'post'
		, rule: 'debits.sum = credits.sum', result: 'Balanced total', unit: '¢'
		, fields: [['debits', 'Debits (cents)', '100'], ['credits', 'Credits (cents)', '60, 40', '60, 39']]
		, reason: 'Debits and credits must balance.'
	}
	, {
		name: 'Budget', call: 'allocated'
		, rule: 'shares.sum = budget', result: 'Allocated', unit: '¢'
		, fields: [['budget', 'Budget (cents)', '100'], ['shares', 'Shares (cents)', '33, 33, 34', '33, 33, 33']]
		, reason: 'The shares must add up to the budget.'
	}
	, {
		name: 'Interval', call: 'width'
		, rule: 'lo ≤ hi', result: 'Width'
		, fields: [['lo', 'Lower endpoint', '3', '10'], ['hi', 'Upper endpoint', '10', '3']]
		, reason: 'The lower endpoint must not exceed the upper endpoint.'
	}
	, {
		name: 'Percentage', call: 'remaining'
		, rule: 'used ≤ 100', result: 'Remaining', unit: '%'
		, fields: [['used', 'Percentage used', '65', '101']]
		, reason: 'The percentage must not exceed 100.'
	}
	, {
		name: 'Triple', call: 'sumThree'
		, rule: 'items.size = 3', result: 'Sum'
		, fields: [['items', 'Three numbers', '2, 3, 5', '2, 3']]
		, reason: 'The list must contain exactly three numbers.'
	}
];
const lists = new Set(['debits', 'credits', 'shares', 'items']);
const { document } = globalThis;
const form = document.querySelector('.constraint-lab');
const fields = form.querySelector('.constraint-fields');
const choices = form.querySelector('.constraint-choices');
const output = form.querySelector('output');
let example;
let request = 0;
let api;
let attempts = 0;

/** Show only the result for the currently displayed values. */
function clearResult()
{
	request++;
	output.dataset.state = 'ready';
	output.textContent = 'Check these values or try an invalid example.';
}

/**
 * Populate the form without guessing the result of the Lean call.
 *
 * @param invalid - Whether to use the counterexample values.
 */
function populate(invalid)
{
	fields.replaceChildren();
	for(const [name, title, good, bad] of example.fields)
	{
		const label = document.createElement('label');
		label.textContent = title;
		const input = document.createElement('input');
		input.name = name;
		input.value = invalid ? bad ?? good : good;
		input.maxLength = 256;
		input.autocomplete = 'off';
		if(!lists.has(name)) input.inputMode = 'numeric';
		label.append(input);
		fields.append(label);
	}
	clearResult();
}

for(const [index, button] of Array.from(choices.children).entries())
{
	const item = examples[index];
	button.onclick = () => {
		for(const option of choices.children) option.setAttribute('aria-pressed', String(option === button));
		example = item;
		form.querySelector('code').textContent = item.rule;
		populate(false);
	};
}
example = examples[0];
form.oninput = clearResult;
form.elements.valid.onclick = () => populate(false);
form.elements.invalid.onclick = () => {
	populate(true);
	form.requestSubmit();
};
form.onsubmit = async event => {
	event.preventDefault();
	const current = ++request;
	const payload = {};
	for(const input of fields.querySelectorAll('input'))
	{
		const list = lists.has(input.name);
		const parts = list ? input.value.split(',') : [input.value];
		if(parts.some(part => !/^\d+$/.test(part.trim())))
		{
			output.dataset.state = 'invalid';
			output.textContent = 'Not sent to Lean. Enter whole numbers without signs or decimal points.';
			input.focus();
			return;
		}
		payload[input.name] = list ? parts.map(BigInt) : BigInt(parts[0]);
	}
	output.dataset.state = 'loading';
	output.textContent = 'Loading the Lean package…';
	try
	{
		if(!api)
		{
			const url = new URL('./lean-constraints/runtime/lean-constraints.mjs', import.meta.url);
			if(attempts) url.searchParams.set('retry', String(attempts));
			api = await import(url.href);
		}
	}
	catch
	{
		attempts++;
		if(current !== request) return;
		output.dataset.state = 'error';
		output.textContent = 'Package unavailable. Check your connection and try again.';
		return;
	}
	if(current !== request) return;
	try
	{
		const result = api[example.call](payload);
		output.dataset.state = 'accepted';
		output.textContent = 'Accepted. ' + example.result + ': ' + result + (example.unit ?? '') + '.';
	}
	catch(error)
	{
		const rejected = error.message === 'Component copied call failed (5)';
		output.dataset.state = rejected ? 'rejected' : 'error';
		output.textContent = rejected ? 'Rejected. ' + example.reason : 'The package failed to run. Reload to retry.';
	}
};
