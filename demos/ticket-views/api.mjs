/** @file Scoped access to primary Tickets in the installed anchored Bundle example. */

/**
 * Bind the installed Ticket operations. A scope owns the primary lease only.
 *
 * @param api - Initialized @owned/borrows bindings.
 */
export function ticketViews(api)
{
	const wrap = (lease, independent) => {
		let closed = false;
		const live = () => {
			if(closed || lease.disposed) throw new ReferenceError("Expired Ticket View");
			return lease;
		};
		const dispose = () => {
			if(closed) return false;
			closed = true;
			lease.dispose();
			return true;
		};
		try
		{
			const serial = () => api.serial(live().get());
			const label = () => api.label(live().get());
			const view = Object.freeze({
				serial, label, snapshot: () => ({ serial: serial(), label: label() })
				, retain: () => wrap(live().retain(), true)
				, ...independent ? { dispose } : {}
			});
			return independent ? view : Object.freeze({
				primary: () => { live(); return view; }, dispose
			});
		}
		catch(error)
		{
			try
			{ dispose(); }
			catch { /* Preserve the original construction error. */ }
			throw error;
		}
	};
	return Object.freeze({ open: bundle => wrap(api.primary(bundle), false) });
}
