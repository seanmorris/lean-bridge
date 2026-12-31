/** @file Typed access to the installed primary Ticket companion. */
import type api from "@owned/borrows";
import type { Bundle, LeanValue } from "@owned/borrows";

declare const live: unique symbol;

/** An anchored primary. Its scope owns the lease. */
export interface TicketView {
	readonly [live]: true;
	serial(): bigint;
	label(): string;
	snapshot(): { serial: bigint, label: string };
	retain(): OwnedTicketView;
}

/** An independent root returned by retain(). */
export interface OwnedTicketView extends TicketView {
	dispose(): boolean;
}

/** Releasing a scope leaves the supplied Bundle alone. */
export interface TicketScope {
	primary(): TicketView;
	dispose(): boolean;
}

export function ticketViews(bindings: typeof api): Readonly<{ open(bundle: LeanValue<Bundle>): TicketScope }>;
