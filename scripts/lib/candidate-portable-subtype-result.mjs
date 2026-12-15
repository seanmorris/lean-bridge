/** @file Distinguish a direct positive-natural result from the reply of a callback inside the export. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPortableCheckedObservations} from "./candidate-portable-checked.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const subtypeDonor = "37237d039c1103b79fad973c281c5a02b2f6450f14d49c8bf9262419f22fdadb";
export const resultClients = {
	ruby: {ext: "rb", digest: "281803eadae53ad78935285da5cc22162a43643199c6ee1dbef8e02a06faa6ae"}
	, rust: {ext: "rs", digest: "7d1c2dce5d00c0d7d2667cd08f996bf8930a983893a3ce7c048c985da57606c5"}
};
export const positiveSource = "4eef12901f9b50dbecd449a8f03c112a5e9977618093637cb9e2a22fee7359f6";
/**
 * Check the result declaration selected by the positive export.
 *
 * @param ir - Public binding IR for this author route.
 */
export function positiveExportResult(ir)
{
	const hits = ir.declarations.filter(d => d.id === "lean:CallbackSubtypes.callHost");
	assert.equal(hits.length,1);
	const f = hits[0], refinements = f.source.extensions["lean-lang.org/refinements"];
	assert.deepEqual([f.name, f.source.declaration, f.result.ownership, f.result.type, refinements],
		["callHost","CallbackSubtypes.callHost","copy",{kind: "primitive",name: "nat"}
			, {parameters: [null],result: {kind: "subtype",constructor: null}}]);
	assert.equal(f.parameters.length,1);
	assert.equal(f.parameters[0].type.kind,"named");
	assert.equal(ir.types.find(t => t.id === f.parameters[0].type.id)?.kind,"callback");
	return {declaration: f.id,position: "result",carrier: f.result.type,refinement: refinements.result};
}
/**
 * Match the actual return value and public type to the selected host.
 *
 * @param host - Downstream language or runtime profile.
 * @param row - Recorded observations for one author route.
 */
export function positiveResultObservation(host, row)
{
	assert.ok(Object.hasOwn(resultClients,host));
	const r = row.runs[host], p = row.packages[host];
	assert.equal(p.archive,r.archive); assert.equal(p.model,row.model); assert.equal(p.binding,row.binding);
	assert.equal(r.bounds,resultClients[host].digest);
	checkPortableCheckedObservations("callback-subtype",host,r);
	if(host === "rust") assert.equal(r.sourceRemoved,true);
	return {archive: r.archive,caller: r.bounds,trace: sha256(canonicalJson(r.observations)),value: String((1n<<130n)+7n),recovered: "1"};
}

/**
 * Admit exactly the previously missing Ruby and Rust export results; Python already has one.
 *
 * @param exact - Installed observations indexed by matrix position.
 * @param ledger - Accepted candidate receipts and their digests.
 * @param read - Read a retained input by name.
 */
export function addPositiveExportResults(exact,ledger,read)
{
	const pin=ledger.portableSubtypeResult;
	if(!pin) return 0;
	const name="portable-subtype-result", bytes=read(name), r=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(r));
	assert.equal(sha256(bytes),pin.sha256);
	assert.equal(pin.sha256,"ce9d46c811cf5f39482f7dac23faae72007787f5fbbf9758d1c4e1f18e65ea56");
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	const prior=read("portable-callback-subtype"), d=JSON.parse(prior);
	assert.equal(sha256(prior),subtypeDonor); assert.equal(ledger.portableChecked["callback-subtype"].sha256,subtypeDonor);
	assert.deepEqual([r.schemaVersion,r.scope,ledger.candidate,r.candidate,d.candidate,r.donor,r.source],
		[1,"installed-portable-subtype-export-result",corpusCandidate,corpusCandidate,corpusCandidate,subtypeDonor,positiveSource]);
	assert.deepEqual(Object.keys(r.rows).sort(),["ordinary","reviewed"]);
	const keys=[];
	for(const [route,path] of [["ordinary","ordinary-source"],["reviewed","reviewed-ir"]])
	{
		const row=r.rows[route], donor=d.routes[route];
		assert.deepEqual([row.upload,row.model,row.binding,row.receipt],[d.uploads[route].id,donor.model,donor.binding,donor.receipt]);
		assert.deepEqual(row.site,{
			declaration: "lean:CallbackSubtypes.callHost",position: "result"
			, carrier: {kind: "primitive",name: "nat"}
			, refinement: {kind: "subtype",constructor: null}});
		assert.deepEqual(Object.keys(row.clients).sort(),["ruby","rust"]);
		for(const host of Object.keys(resultClients))
		{
			assert.deepEqual(row.clients[host],positiveResultObservation(host,donor));
			const key=[host,"subtype",path,"result"].join("/");
			assert.ok(!exact.has(key),key); keys.push(key);
		}
	}
	for(const key of keys) exact.set(key,{evidence: name,voComment: pin.voComment});
	return keys.length;
}
