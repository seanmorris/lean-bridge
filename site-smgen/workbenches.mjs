/** @file Map demo slugs to individual React modules. */
// Only demo entries become browser modules. No React Router or guide modules.
const entries = import.meta.glob([
	'../site/app/routes/*.tsx'
	, '!../site/app/routes/{home,gallery,not-found}.tsx'
]);

/**
 * Import a registered workbench on demand.
 *
 * @param slug - Registered demo.
 */
export function loadWorkbench(slug)
{
	const route = slug === 'lean-sweep-and-prune' ? 'sweep' : slug.slice(5);
	const load = entries['../site/app/routes/' + route + '.tsx'];
	if(!load) throw new Error('No workbench for ' + slug);
	return load();
}
