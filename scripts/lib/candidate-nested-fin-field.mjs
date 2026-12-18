/** @file Join an actual Fin bound to the checked field, not merely to its wire representation Nat. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { addNestedBrowserCells } from "./candidate-nested-browser-cells.mjs";
import { npmContractProfiles } from "./candidate-npm-contracts.mjs";

const bound={kind: "fin",bound: "10"};
export const nestedFieldLean="31351649eecd9d596696e32350059f672d0ee42cd7604237e0966c5b664279e8";
const typedSource="779b2956a2700bd3689cd8881ca7c92f3b288b084c4d30d19469f3f4eab05295";
const term="lean:NestedCheckedRecords.Packet";

/**
 * Require the field index and the named input-site refinement to agree in the installed IR.
 *
 * @param ir - Shipped binding contract.
 */
export function nestedFinField(ir)
{
	const one=xs=>{assert.equal(xs.length,1);return xs[0];};
	const rec=one(ir.types.filter(t=>t.id===term && t.kind==="record")),d=one(ir.declarations.filter(x=>x.id==="lean:NestedCheckedRecords.first"));
	assert.deepEqual(rec.fields.map(f=>[f.name,f.type]),["digit","word"].map(n=>[n,{kind: "primitive",name: "nat"}]));
	const nominal=rec.source.extensions["lean-lang.org/nominal-refinements"];assert.deepEqual(nominal,{kind: "record",fields: [bound,null]});
	assert.deepEqual(d.parameters.map(p=>p.type),[{kind: "named",id: term}]);
	const use=one(d.source.extensions["lean-lang.org/refinements"].parameters);assert.equal(use.name,"NestedCheckedRecords.Packet");assert.equal(use.kind,"checked-record");
	assert.deepEqual(one(use.fields.filter(f=>f.name==="digit")).refinement,bound);
	return {record: term,field: "digit",bound: "10",site: d.id};
}

/**
 * Verify that real JS assertions visit all ten allowed digits and distinguish the Fin rejection from the outer relation.
 *
 * @param source - Original hosted Node and browser caller.
 */
export function nestedFinJs(source)
{
	for(const s of ["const valid = packet(round % 10n, round + 10n)",'invoke("first", [valid], round + 10n','refused("first", [packet(10n, 12n)]',"digit must be bigint below 10",'refused("first", [packet(4n, 2n)], rejected.firstPacket)','"recovery after late rejection"); recoveries++'])
		assert.ok(source.includes(s),"Missing executed Fin field witness: "+s);
	return sha256(source);
}

/**
 * Grant a single Fin field per profile and route on the authenticated nested npm receipt.
 *
 * @param exact - Already qualified matrix positions.
 * @param ledger - Release pins.
 * @param read - Evidence bytes.
 */
export function addNestedFinFields(exact,ledger,read)
{
	const pin=ledger.nestedFinField;if(!pin) return 0;
	assert.equal(addNestedBrowserCells(new Map(),ledger,read),40);
	const raw=read("nested-fin-field"),r=JSON.parse(raw),base=JSON.parse(read("nested-record-npm"));
	assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.parent,r.lean,r.zip,r.upload],[1,"installed-npm-nested-fin-field",corpusCandidate,ledger.nestedBrowser.sha256,nestedFieldLean,base.hosted.artifact.sha256,base.hosted.artifact.id]);
	const originals=base.routes.filter(b=>b.route.endsWith("-full"));assert.deepEqual(r.routes.map(v=>v.route),originals.map(v=>v.route));const ids=[];
	for(const [i,row] of r.routes.entries())
	{
		const b=originals[i],t=row.typed;assert.deepEqual(row.build,b.build);
		assert.deepEqual(row.contract,{record: term,field: "digit",bound: "10",site: "lean:NestedCheckedRecords.first"});
		assert.deepEqual([row.caller,t.component,t.runtime,t.receiptSha256,t.declarationsSha256,t.sourceSha256],[b.callers["check.mjs"],b.build.componentArchiveSha256,b.build.runtimeArchiveSha256,b.build.receiptSha256,b.typescript.declarationsSha256,typedSource]);
		assert.deepEqual(t.result,{accepted: 10,unchanged: 10,refused: ["-1","10"],recovered: "11",outputDigits: ["0","0"]});
		for(const k of ["emittedSha256","compilerSha256"]) assert.match(t[k],/^[a-f0-9]{64}$/u);
		assert.equal(t.compilerSha256,b.typescript.compilerSha256);assert.equal(t.tsc,b.typescript.tsc);assert.match(t.node,/^v22\.\d+\.\d+$/u);
		assert.deepEqual(Object.keys(row.reports).sort(),["browser-javascript","browser-react","browser-worker","node-javascript"]);for(const digest of Object.values(row.reports)) assert.match(digest,/^[a-f0-9]{64}$/u);
		const path=i===0 ? "ordinary-source" : "reviewed-ir";for(const h of npmContractProfiles) ids.push([h,"fin",path,"field"].join("/"));
	}
	for(const id of ids) assert.ok(!exact.has(id),id);
	for(const id of ids) exact.set(id,{evidence: "nested-fin-field",voComment: pin.voComment});return ids.length;
}
