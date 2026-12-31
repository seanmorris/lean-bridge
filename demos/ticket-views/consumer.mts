/** @file Typecheck the companion against either installed authoring route. */
import api, { type Bundle, type LeanValue } from "@owned/borrows";
import { ticketViews, type TicketView, type OwnedTicketView } from "./api.mjs";

const views = ticketViews(api);

/**
 * The caller owns the input and the returned independent value.
 *
 * @param bundle - Whole owner for the input record.
 */
export function keepPrimary(bundle: LeanValue<Bundle>): OwnedTicketView
{
	const scope = views.open(bundle);
	try
	{
		const child: TicketView = scope.primary();
		const serial: bigint = child.serial();
		const label: string = child.label();
		const copy = child.snapshot();
		if(copy.serial !== serial || copy.label !== label) throw Error("Unexpected Ticket");
		return child.retain();
	}
	finally
	{ scope.dispose(); }
}

/**
 * Compile-only negative checks.
 *
 * @param bundle - Whole owner.
 * @param child - Borrowed child.
 */
export function refusals(bundle: LeanValue<Bundle>, child: TicketView)
{
	// @ts-expect-error Borrowed children cannot be closed.
	child.dispose();
	// @ts-expect-error A plain payload cannot anchor primary.
	views.open(bundle.get());
	// @ts-expect-error Detached fields do not carry the private brand.
	const forged: TicketView = { serial: child.serial, label: child.label, snapshot: child.snapshot, retain: child.retain };
	void forged;
}
