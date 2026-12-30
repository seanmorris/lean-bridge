/** @file Strict external client of the selected browser packages. */
import { createViews as ticket, type View as Ticket } from "@vo/ticket-browser";
import { createViews as yaml, type View as Node } from "@vo/yaml-browser";
import { connect as remote } from "@vo/yaml-browser/client";
import { connect as tickets } from "@vo/ticket-browser/client";

const errors = async (t: Ticket, n: Node, endpoint: globalThis.Worker) => {
	// @ts-expect-error A borrowed value cannot dispose an owner.
	t.dispose();
	// @ts-expect-error Ticket resources and YAML resources are distinct.
	n.withKey("k", t);
	// @ts-expect-error A number index is required.
	n.at("0");
	// @ts-expect-error A detached copy is not a live value.
	n.withIndex(0, n.snapshot());
	// @ts-expect-error Creating a Ticket requires a bigint serial.
	ticket().make(42, "north");
	const worker = remote(endpoint);
	// @ts-expect-error A worker call is asynchronous.
	const document: Node = worker.parse("value");
	const scope = await tickets(endpoint).make(0n, "left");
	// @ts-expect-error Borrowed Ticket fields belong to the child.
	scope.label();
	void document;
};
void errors;

const t = ticket(), y = yaml();
try
{
	const holder = t.make(42n, "north");
	const saved = holder.primary().retain();
	holder.dispose();
	if(saved.serial() !== 42n || saved.snapshot().label !== "north") throw new Error("Ticket mismatch");
	saved.dispose();
	const stream = y.parse("tasks: [lint, test]\nnumber: 9007199254740993\n");
	const doc = stream.at(0)!;
	const edited = doc.withKey("number", doc.get("tasks")!.at(1)!);
	const copy = edited.get("number")!.snapshot();
	if(copy.kind !== "str" || copy.s !== "test") throw new Error("Edit mismatch");
	const original = doc.get("number")!.snapshot();
	if(original.kind !== "int" || original.n !== 9007199254740993n) throw new Error("Corrupt input");
	stream.dispose();
	edited.dispose();
	if(t.stats().leases + y.stats().leases !== 0) throw new Error("Live leases");
}
finally
{
	t.close();
	y.close();
}
console.log("Strict consumer passed with seven expected errors");
