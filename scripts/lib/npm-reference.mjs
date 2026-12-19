/** @file Reconcile only the named, installed npm positions on the repaired product. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sha256 } from "../../src/capsule/node.mjs";
import { typeSurfaceCells } from "../../src/adoption/type-surface.mjs";
import { repairedCursorPositions } from "./repaired-cursor-inventory.mjs";

const revision = "f3376a057d6bef9e0a88ea157d7e21c4245dfcf9";
const root = "docs/evidence/package-repair-f3376a0/";
const index = "docs/evidence/npm-reference-f3376a0.json";
const profiles = ["node-javascript", "node-typescript", "browser-javascript", "browser-react", "browser-worker"];
const routes = { ordinary: "ordinary-source", reviewed: "reviewed-ir" };
const previous = "docs/evidence/candidate-226b7fe8/npm-workshop-cursor.json";
const files = ["async-cursor"

	, "npm-exchanges"

	, "npm-ticket-field"

	, "npm-sync-gaps"

	, "workshop-immediate-io"
	, "npm-workshop-objects-hosted"
	, "workshop-settlements-hosted"
	, "pulls-failures"];

// These are the types in the installed declarations, not a projection from the
// language-wide capability table. Keep input callbacks distinct from leases.
const mappings = {
	"async-iterator": ["AsyncIterableIterator<Box> & { return(value?: unknown): Promise<IteratorResult<Box>> }"
		, "open_cursor yields the registered Box instance. Await next() before pulling again; await return() to release a pending pull."]
	, resource: ["Ticket (LeanLease)", "Keep a Ticket alive with retain() and release each owned reference with dispose()."]
	, callback: ["Callable callback", "Pass a function matching the generated call signature. An exported callback lease also provides retain() and dispose()."]
	, closure: ["Callable closure", "The generated interface specifies the arguments and result. Release a returned closure lease with dispose()."]
	, "host-object": ["Registered Box instance", "Pass the Box constructor to withHosts. Methods and callbacks exchange instances of that class, not plain object copies."]
	, io: ["(box: Box) => Box", "Workshop.identity returns the same host object synchronously. An IO failure throws IOError."]
	, iterator: ["IterableIterator<number> & { return(): IteratorResult<number> }", "Pulls.sequence returns a synchronous iterator. Call return() when stopping early."]
	, task: ["Promise<Box> & { cancel(): boolean }", "Await Workshop.start for its result. Task failures reject the promise."]
	, cancellation: ["cancel(): boolean", "Call cancel on the pending task. The boolean reports the cancellation request; await settlement separately."]
	, eio: ["IterableIterator<number> (throws EIO_Pulls_checked)", "The checked iterator factory throws EIO_Pulls_checked with a string payload on declared failure."]
	, "declared-error": ["EIO_Pulls_checked | Step_Pulls_checked", "Catch the generated error class for the failing phase: factory or iterator step. Read its payload separately from successful values."]
};
const specific = {
	"callback/result": "Callable callback lease (LeanLease)"
	, "callback/field": "TariffInput.quote (callable) or Tariff.quote (callable lease)"
	, "closure/field": "TariffInput.quote (callable) or Tariff.quote (callable lease)"
	, "host-object/field": "Pair<Box>.lead and Pair<Box>.spare: Box"
	, "host-object/callback-result": "Box | PromiseLike<Box>"
	, "resource/field": "Bundle.primary: Ticket"
};

/**
 * Bind each mapping to its public declaration and exact package set.
 *
 * @param record Captured public types.
 * @param source Download provenance.
 * @param row Reproduced package metadata.
 * @param key Suite and module name.
 */
export function verifyDeclarations(record, source, row, key)
{
	const item = record.packages[key + "/" + row.route];
	assert.deepEqual(item, {
		upload: (source.provenance ?? source.hosted).upload
		, receipt: row.receipt
		, component: row.component.sha256 ?? row.component
		, declarations: row.declarations
	});
	const types = record.declarations[item.declarations];
	assert.equal(sha256(types), row.declarations);
	const required = {
		"cursor/Workshop": ['"open_cursor"(arg_b: _I0): AsyncIterableIterator<_I0> & {return(value?: unknown): Promise<IteratorResult<_I0>>}']
		, "Pulls/Pulls": ["function checked(", "IterableIterator<number>", "EIO_Pulls_checked", "Step_Pulls_checked", "readonly payload: string;"]
		, "Gauge/Gauge": ['readonly "lead": _I0;', 'readonly "spare": _I0;']
		, workshop: ['"identity"(arg_b: _I0): _I0;', '"start"(arg_n: number): Promise<_I0> & {cancel(): boolean}', "(value: _I0) => _I0 | PromiseLike<_I0>"]
		, tariff: ['readonly "quote": Callback', 'function packQuote(', 'function unpackQuote(']
		, "application-callbacks": ["function visitApplicationQuote(", "extends LeanLease"]
		, ticket: ['readonly "primary": Ticket;', "function retainTicket(", "function withFunction("]
	};
	for(const fragment of required[key]) assert.ok(types.includes(fragment), key + ": " + fragment);
}

/** Reconcile installed declarations and route-specific receipts before mapping any position. */
export async function npmReference()
{
	const record = JSON.parse(await readFile(index));
	const reports = await Promise.all(files.map(async file => JSON.parse(await readFile(root + file + ".json"))));
	const [cursor, exchange, field, sync, io, workshop, settlements, failures] = reports;
	const ids = repairedCursorPositions(await readFile(previous), cursor, new Set());
	const sources = {cursor, ...exchange.suites, ...sync.suites, workshop};
	for(const [name, source] of Object.entries(sources))
	{
		const builds = source.builds ?? source.independent?.builds;
		const rows = (builds?.rows ?? source.rows).filter(row => row.module !== "Inspector");
		assert.deepEqual(rows.map(row => row.route), Object.keys(routes));
		for(const row of rows)
			verifyDeclarations(record, source, row, row.module ? name + "/" + row.module : name);
	}
	for(const [key, rows] of [["ticket", field.rows], ["workshop", io.rows]
		, ["workshop", settlements.report.rows]
		, ["Pulls/Pulls", failures.rows.map(row => row.build)]])
		for(const row of rows)
		{
			const pkg = record.packages[key + "/" + row.route];
			assert.equal(row.receipt, pkg.receipt);
			if(row.component) assert.equal(row.component.sha256 ?? row.component, pkg.component);
			if(row.declarations) assert.equal(row.declarations, pkg.declarations);
		}
	const references = [], observations = [];
	const origins = [[0], [1], [1, 2], [3], [4, 5], [5], [5, 6], [3, 7]];
	const uploads = [[cursor.provenance]

		, Object.values(exchange.suites).map(x => x.hosted)
		, [exchange.suites.ticket.hosted]
		, Object.values(sync.suites).map(x => x.provenance)
		, [workshop.hosted]
		, [workshop.hosted]
		, [workshop.hosted, settlements.hosted]
		, [sync.suites.Pulls.provenance]];
	const positions = new Set();
	for(const [i, report] of reports.entries())
	{
		const cells = i === 0 ? ids : report.positions;
		const id = "npm-installed-" + files[i];
		const pins = [index

			, "scripts/lib/npm-reference.mjs"

			, "scripts/capture-npm-reference.mjs"
			, "tests/helpers/npm-reference-tests.mjs"
			, ...origins[i].map(n => root + files[n] + ".json")];
		if(!i) pins.push(previous, "scripts/lib/repaired-cursor-inventory.mjs");
		references.push({
			id, kind: "installed", revision
			, command: "node --test tests/helpers/npm-reference-tests.mjs && node scripts/compare-package-repair-coverage.mjs --check --process-audits --reference-review"
			, scope: "Installed " + files[i] + " calls from both author routes. Exact package and declaration identities are retained with the paired process reports."
			, files: await Promise.all(pins.sort().map(async path => ({path, sha256: sha256(await readFile(path))})))
			, artifacts: uploads[i].map(a => ({path: id + "/" + a.upload + ".zip", sha256: a.digest.slice(7)}))
		});
		for(const path of Object.values(routes))
			for(const shape of new Set(cells.map(c => c.split("/")[1])))
			{
				const selected = cells.filter(c => c.startsWith(profiles[0] + "/" + shape + "/" + path + "/"));
				const slots = selected.map(c => c.split("/")[3]);
				assert.ok(slots.length);
				for(const profile of profiles)
					for(const slot of slots)
					{
						const cell = [profile, shape, path, slot].join("/");
						assert.ok(cells.includes(cell) && !positions.has(cell), cell);
						positions.add(cell);
					}
				const [type, note] = mappings[shape];
				const stageNotes = {
					analysis: path === "ordinary-source" ? "Compiler-derived declarations." : "Independently reviewed IR matched the compiler input."
					, generation: "Checked the installed index.d.ts against both reproduced archives."
					, compilation: "Compiled the Lean module and exercised typed clients."
					, packaging: "Verified the component and runtime package receipt."
					, installedExecution: "Verified installed calls in Node and browser clients, including workers and React."
				};
				observations.push({
					id: [id, shape, path].join("-")
					, profiles
					, shapes: [shape]
					, positions: slots
					, path
					, scope: "Installed " + files[i] + " examples on " + path + "."
					, hostTypes: {[shape]: Object.fromEntries(slots.map(slot => [slot, specific[shape + "/" + slot] ?? type]))}
					, stages: Object.fromEntries(Object.entries(stageNotes).map(([stage, message]) =>
						[stage, {state: "passed", evidence: [id], note: message}]))
					, limitations: ["Only the exercised generated signatures and positions on this npm build."]
					, conversionNotes: {[shape]: note}
				});
			}
	}
	assert.equal(positions.size, 250);
	return {references, observations, positions};
}

/**
 * Replace complete, disjoint legacy observations. Never drop an adjacent position.
 *
 * @param inventory Validated type-surface document and contracts.
 * @param evidence Authenticated npm positions and installed receipts.
 */
export function reconcileNpm(inventory, evidence)
{
	const {document, ...contracts} = inventory;
	const {references, observations, positions} = evidence;
	const proposed = structuredClone(document);
	const before = typeSurfaceCells(document, contracts);
	const retired = new Set();
	for(const cell of before)
		if(positions.has(cell.id))
		{
			assert.notEqual(cell.stages.installedExecution.state, "passed", cell.id);
			if(cell.observation) retired.add(cell.observation);
		}
	for(const cell of before)
		if(retired.has(cell.observation)) assert.ok(positions.has(cell.id), cell.id);
	proposed.observations = proposed.observations.filter(o => !retired.has(o.id));
	proposed.observations.push(...observations);
	proposed.evidence.push(...references);
	const after = typeSurfaceCells(proposed, contracts);
	const changed = after.filter((cell, i) => JSON.stringify(cell) !== JSON.stringify(before[i]));
	assert.deepEqual(changed.map(cell => cell.id).sort(), [...positions].sort());
	return proposed;
}
