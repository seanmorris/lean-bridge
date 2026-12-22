/** @file Load the guide example when the reader first uses it. */
const form = globalThis.document.querySelector('.constraint-lab, .yaml-lab');
const yaml = form.querySelector('.yaml-start');
form.hidden = false;
const start = async event => {
	if(event.type === 'click' && !event.target.closest('button')) return;
	event.preventDefault();
	if(yaml) yaml.disabled = true;
	try
	{
		if(yaml) await import('../l4yaml/lab.mjs');
		else await import('./playground.mjs');
		form.removeEventListener('click', start);
		form.removeEventListener('submit', start);
		if(yaml) return;
		if(event.type === 'click') event.target.closest('button').click();
		else form.requestSubmit();
	}
	catch
	{
		(yaml || form.querySelector('output')).textContent = 'Unable to load the example. Reload to retry.';
	}
};
form.addEventListener('click', start);
form.addEventListener('submit', start);
