/** @file Load the rules on the first action, not on a documentation visit. */
const form = globalThis.document.querySelector('.constraint-lab');
form.hidden = false;
const start = async event => {
	if(event.type === 'click' && !event.target.closest('button')) return;
	event.preventDefault();
	try
	{
		await import('./playground.mjs');
		form.removeEventListener('click', start);
		form.removeEventListener('submit', start);
		if(event.type === 'click') event.target.closest('button').click();
		else form.requestSubmit();
	}
	catch
	{
		form.querySelector('output').textContent = 'Unable to load the example. Reload to retry.';
	}
};
form.addEventListener('click', start);
form.addEventListener('submit', start);
