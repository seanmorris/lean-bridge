/**
 * Exercise the ordinary installed operations alongside generated companions.
 *
 * @file
 */
import bundleApi from "@owned/borrows";
import yamlApi from "@lean-bridge/yaml-views";
import * as tickets from "@vo/ticket-browser";
import * as yaml from "@vo/yaml-browser";
import { runWorker } from "./scenario.mjs";
import { mountClients } from "./react.mjs";

const serial = 9007199254740993n, label = "gate\0💠";
const checks = new Set(), rejected = new Set();
const check = (name, condition) => {
	if(!condition || checks.has(name)) throw new Error("Failed or duplicate check " + name);
	checks.add(name);
};
const refuse = async(name, invoke, expected) => {
	try
	{ await invoke(); }
	catch(error)
	{
		const ok = expected instanceof RegExp ? expected.test(error.message) : error.name === expected;
		if(!ok) throw new Error(name + " got " + error.name + " " + error.message, { cause: error });
		if(rejected.has(name)) throw new Error("Duplicate refusal " + name, { cause: error });
		rejected.add(name);
		return;
	}
	throw new Error("Unexpected acceptance " + name);
};
const empty = stats => stats.owners === 0 && stats.leases === 0;
const directTicket = async() => {
	const t = tickets.createViews();
	const ticket = bundleApi.newTicket(serial, label);
	const make = () => bundleApi.copyValue({
		primary: ticket.get(), spare: { tag: "none" }, peers: [], history: []
		, payload: { count: -1n, bytes: new Uint8Array() }
	}, { resultOf: "echoRecord" });
	try
	{
		const root = make(), scope = t.open(root), child = scope.primary();
		await refuse("Ticket wrong type", () => t.open(ticket), /./u);
		await refuse("Ticket forged bundle", () => t.open({ ...root }), /./u);
		await refuse("Ticket stays local", () => structuredClone(child), "DataCloneError");
		const sibling = t.open(root), kept = child.retain(), other = child.retain();
		check("Ticket repeated borrowed read", Array.from({ length: 64 }).every(() =>
			child === scope.primary() && child.serial() === serial && child.label() === label));
		const copy = child.snapshot();
		copy.serial = 1n;
		check("Ticket detached copy", child.snapshot().serial === serial);
		check("Ticket double dispose", scope.dispose() && !scope.dispose());
		await refuse("Ticket expired lease", child.label, "ReferenceError");
		const alias = root.share();
		root.dispose();
		check("Ticket surviving anchor", sibling.primary().label() === label);
		alias.dispose();
		await refuse("Ticket lost anchor", sibling.primary, "ReferenceError");
		sibling.dispose();
		other.dispose();
		check("Ticket independent retain", kept.serial() === serial && kept.label() === label);
		kept.dispose();
		const moving = make(), previous = t.open(moving), stale = previous.primary();
		let blocked = false;
		const transferred = bundleApi.moveRecord(moving, value => {
			try
{ stale.serial(); }
			catch(error)
{ blocked = error instanceof ReferenceError; }
			return value;
		});
		check("Ticket transfer invalidates inside callback", blocked);
		await refuse("Ticket moved child", stale.retain, "ReferenceError");
		previous.dispose();
		transferred.dispose();
		const reentrant = make(), nested = t.open(reentrant);
		let callbackExpired = false;
		await refuse("Ticket reentrant close", () => bundleApi.callbackRecord(reentrant, value => {
			reentrant.dispose();
			try
{ nested.primary(); }
			catch(error)
{ callbackExpired = error instanceof ReferenceError; }
			return value;
		}), /expired|invalid argument/iu);
		nested.dispose();
		check("Ticket callback checked anchor", callbackExpired);
		check("Ticket base recovery", bundleApi.serial(ticket) === serial);
		check("Ticket no leases", empty(t.stats()));
		const final = t.make(5n, "final").primary();
		check("Ticket shutdown", t.close() && !t.close() && empty(t.stats()));
		await refuse("Ticket retired read", final.serial, "ReferenceError");
		await refuse("Ticket retired root", () => t.make(0n, ""), "ReferenceError");
		return { serial: String(serial), label, leases: t.stats().leases };
	}
	finally
	{
		t.close();
		ticket.dispose();
	}
};
const directYaml = async() => {
	const y = yaml.createViews(), second = yaml.createViews();
	try
	{
		const source = "tasks: [lint, test]\nretries: 9007199254740993\nother: 7\n";
		const stream = y.parse(source), doc = stream.at(0), tasks = doc.get("tasks"), value = doc.get("retries");
		check("YAML node shapes", tasks.kind() === "seq" && tasks.size() === 2n && tasks.at(2) === undefined);
		check("YAML shared leases", Array.from({ length: 5000 }).every(() => stream.at(0).get("tasks") === tasks));
		check("YAML original order", doc.keyAt(0).snapshot().s === "tasks" && doc.at(0).kind() === "seq");
		check("YAML cache hits", y.stats().hits >= 10000);
		await refuse("YAML stays local", () => structuredClone(tasks), "DataCloneError");
		await refuse("YAML wrong container", () => tasks.get("x"), /mapping/u);
		await refuse("YAML invalid index", () => tasks.at(-1), "RangeError");
		value.snapshot().n = 0n;
		check("YAML detached snapshot", value.snapshot().n === serial);
		const kept = tasks.retain(), other = doc.get("other");
		const edited = doc.withKey("retries", other), changed = tasks.withIndex(1, other);
		check("YAML edit selection", edited.get("retries").snapshot().n === 7n && changed.at(1).snapshot().n === 7n);
		check("YAML original survives", tasks.at(1).snapshot().s === "test" && value.snapshot().n === serial);
		await refuse("YAML index rollback", () => tasks.withIndex(2, other), /bounds/u);
		await refuse("YAML foreign session", () => doc.withKey("x", second.parse("42").at(0)), "TypeError");
		await refuse("YAML stream replacement", () => doc.withKey("x", stream), /one value/u);
		check("YAML missing key", doc.get("absent") === undefined);
		check("YAML root disposed", stream.dispose() && !stream.dispose());
		await refuse("YAML expired kind", tasks.kind, "ReferenceError");
		await refuse("YAML expired cached value", value.snapshot, "ReferenceError");
		await refuse("YAML expired cached hit", () => doc.get("tasks"), "ReferenceError");
		await refuse("YAML expired cached miss", () => doc.get("absent"), "ReferenceError");
		const copy = kept.snapshot();
		copy.items[0].s = "detached";
		check("YAML survivors", kept.at(0).snapshot().s === "lint" && edited.get("retries").snapshot().n === 7n);
		for(const item of [changed, edited, kept]) item.dispose();
		for(const [name, input, message] of [
			["duplicate", "a: 1\na: 2\n", /Duplicate/u]
			, ["complex", "? [a, b]\n: value\n", /scalar/u]
			, ["precedence", "a: 1\na: 2\n? [b]\n: 3\n", /scalar/u]
		]){
			const parsed = y.parse(input), map = parsed.at(0);
			await refuse("YAML " + name + " lookup", () => map.get("a"), message);
			await refuse("YAML " + name + " edit", () => map.withKey("a", map.at(0)), message);
			check("YAML " + name + " raw available", map.snapshot().kind === "map" && map.keyAt(0) !== undefined);
			parsed.dispose();
		}
		await refuse("YAML invalid document", () => y.parse("["), "TypeError");
		const multi = y.parse("__proto__: 1\né: 2\ne\u0301: 3\n'': 4\n---\n[null, .inf, -.inf, .nan]\n");
		const first = multi.at(0), tags = multi.at(1).snapshot().items;
		check("YAML scalar equality", ["__proto__", "é", "e\u0301", ""].every((k, i) => first.get(k).snapshot().n === BigInt(i + 1)));
		check("YAML tags", tags[0].kind === "null" && tags[1].f.positive === true
			&& tags[2].f.positive === false && tags[3].f.kind === "nan");
		multi.dispose();
		check("YAML no leases", empty(y.stats()));
		const terminal = y.parse("true");
		y.close();
		await refuse("YAML retired read", terminal.snapshot, "ReferenceError");
		await refuse("YAML retired root", () => y.parse("9"), "ReferenceError");
		return { original: String(serial), replacement: "7", leases: y.stats().leases };
	}
	finally
	{
		second.close();
		y.close();
	}
};

globalThis.qualify = async() => {
	try
	{
		const ticket = await directTicket(), document = await directYaml();
		const worker = await runWorker(check, refuse);
		const react = await mountClients(check, refuse);
		return {
			identities: { ticket: tickets.identity, yaml: yaml.identity }
			, ticket
			, document
			, worker
			, react
			, checks: [...checks], rejected: [...rejected]
		};
	}
	finally
	{
		bundleApi.close();
		yamlApi.close();
	}
};
