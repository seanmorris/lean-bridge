/** @file Scoped access to primary Tickets in the installed anchored Bundle example. */
import { viewScopes } from "../shared/view-scope.mjs";

/**
 * Bind the installed Ticket operations. A scope owns the primary lease only.
 *
 * @param api - Initialized installed Ticket bindings.
 */
export function ticketViews(api)
{
	const { start, publish, live, reuse, retain, close } = viewScopes("Ticket");
	const wrap = (owner, lease, independent = true) => publish(owner, lease, () => {
		const serial = () => api.serial(live(view).handle.get());
		const label = () => api.label(live(view).handle.get());
		const view = {
			serial, label, snapshot: () => ({ serial: serial(), label: label() })
			, retain: () => retain(view, wrap)
			, ...independent ? { dispose: () => close(owner) } : {}
		};
		return view;
	});
	return Object.freeze({
		open: bundle => start(owner => {
			const child = wrap(owner, api.primary(bundle), false);
			return Object.freeze({ primary: () => reuse(child), dispose: () => close(owner) });
		})
	});
}
