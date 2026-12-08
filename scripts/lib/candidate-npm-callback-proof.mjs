/** @file Authenticate an erased proof field on both sides of an installed callback, not a direct proof result. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkedCallbackContract} from "./candidate-npm-checked-positions.mjs";
import {addNpmCheckedCells} from "./candidate-npm-checked-cells.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const proofSuite="callback-checked-record",proofBase="npm-"+proofSuite,proofName="npm-callback-proof";
export const proofLean="8e6babb2f13a48d39de6158814b75f54c59173780e1310f2fa521cdd110909b7",proofCaller="a12c3baab79f6f58256f5e9d24d21d3acce1f5c476de7fb84ad4f1a532e3a4e3";
const typedProof="0a8f9721bba147904a730b00a37b7412e521e91ea6935ba2ac32bb013aeecc94";
const engines=["chromium","firefox","webkit"],profiles=["browser-javascript","browser-react","browser-worker"];
const result={argument: ["hi","lo"],result: ["hi","lo"],entries: 1,replyWidth: "7",rejected: true,recovery: "0"};
const contract={record: "lean:CallbackCheckedRecords.Interval",declaration: "lean:CallbackCheckedRecords.callHost",constructor: "CallbackCheckedRecords.mkInterval",erased: "ordered",payload: ["lo","hi"],positions: ["callback-parameter","callback-result"]};

/**
 * A checked pair alone is not evidence of erasure. Require the exact theorem
 * field in the Lean source and only its two Nat payload fields at the shipped callback.
 *
 * @param ir - Binding IR decoded from the installed language package.
 * @param lean - Original candidate module, named by its bundle manifest.
 */
export function erasedIntervalRecord(ir,lean)
{
	assert.equal(sha256(lean),proofLean);const source=lean.toString();
	for(const clause of ["structure Interval where\n  lo : Nat\n  hi : Nat\n  ordered : lo ≤ hi","if h : lo ≤ hi then some ⟨lo, hi, h⟩ else none","def callHost (callback : Interval → Interval) : Nat :="]) assert.ok(source.includes(clause));
	const records=ir.types.filter(t=>t.id===contract.record);assert.equal(records.length,1);const [r]=records;
	assert.deepEqual([r.kind,r.representation,r.fields.map(f=>[f.name,f.type])],["record","copied",["lo","hi"].map(n=>[n,{kind: "primitive",name: "nat"}])]);
	const declarations=ir.declarations.filter(d=>d.id===contract.declaration);assert.equal(declarations.length,1);
	const args=declarations[0].parameters;assert.equal(args.length,1);assert.equal(args[0].type.kind,"named");
	const callbacks=ir.types.filter(t=>t.id===args[0].type.id);assert.equal(callbacks.length,1);const [c]=callbacks;
	const interval={kind: "named",id: contract.record};
	assert.deepEqual([c.kind,c.callable.parameters.map(p=>p.type),c.callable.result.type],["callback",[interval],interval]);
	return structuredClone(contract);
}

/**
 * Connect the erased record to the two positions in the shipped npm callback contract.
 *
 * @param ir - Shipped npm binding.
 * @param lean - Candidate source named by the archive.
 */
export function callbackProofContract(ir,lean)
{
	const record=erasedIntervalRecord(ir,lean),{constructor,positions}=checkedCallbackContract(proofSuite,ir);
	assert.equal(constructor,record.constructor);assert.deepEqual(positions,record.positions);return record;
}

/**
 * Bind the proof, IR and generated TS declarations to the original accepted component bytes.
 *
 * @param dir - Route's archived handoff.
 * @param row - Previously verified receipt, component, runtime and IR pins.
 * @param lean - Actual candidate Lean module.
 */
export async function inspectProofHandoff(dir,row,lean)
{
	const bytes=await readFile(join(dir,"component-package-receipt.json")),r=JSON.parse(bytes);
	assert.deepEqual([sha256(bytes),r.package.sha256,r.runtime.sha256,r.source.treeSha256],[row.receipt,row.component,row.runtime,row.contract.sourceTree]);
	assert.match(r.package.archive,/^[\w.-]+\.tgz$/u);
	const raw=await readFile(join(dir,r.package.archive));assert.equal(sha256(raw),row.component);
	const app=readClosedPackageTarGz(raw,{root: "package",maxInput: 16<<20,maxBytes: 64<<20});
	const manifest=app.get("metadata/component-release-bundle.json"),m=JSON.parse(manifest);
	assert.equal(sha256(manifest),r.componentBundleSha256);assert.equal(sha256(canonicalJson(m.files)),r.componentIdentitySha256);
	const file=m.files.filter(f=>f.path==="source/CallbackCheckedRecords.lean");assert.equal(file.length,1);assert.deepEqual([file[0].sha256,file[0].bytes,file[0].role],[sha256(lean),lean.length,"source"]);
	const ir=app.get("metadata/binding-ir.json"),ts=app.get("index.d.ts");assert.equal(sha256(ir),row.ir);assert.equal(hashBindingIr(JSON.parse(ir)),row.binding);assert.equal(sha256(ts),row.typed.declarationsSha256);
	assert.equal(m.bindingIrSemanticSha256,row.binding);
	return {manifest: sha256(manifest),contract: callbackProofContract(JSON.parse(ir),lean)};
}

/**
 * Verify the executed production observations from every browser, not a list of engines requested.
 *
 * @param rows - The selected route's original browser reports.
 * @param route - Installed route.
 * @param candidate - Expected producer SHA.
 */
export function callbackProofBrowsers(rows,route,candidate)
{
	assert.deepEqual(rows.map(r=>r.profile),profiles);const out={};
	for(const r of rows)
	{
		assert.deepEqual([r.route,r.producerCommit,r.browser.externalNetworkBlocked,r.browser.installedSourcesRemoved],[route,candidate,true,true]);
		const runs=r.browser.executions.filter(x=>x.variant==="production");
		assert.deepEqual(runs.map(x=>x.engine).sort(),engines);
		for(const {observation: o} of runs)
		{
			assert.deepEqual([o.module,o.profile,o.realm],["callbackcheckedrecords",r.profile,r.profile==="browser-worker"?"dedicated-worker":"window"]);
			assert.deepEqual(o.results,{checks: 26,rejections: 12,callbackCalls: 5,route});assert.match(o.hostVersion,/^\d+(?:\.\d+)+$/u);
		}
		out[r.profile]={sha256: sha256(canonicalJson(r)),versions: Object.fromEntries(runs.map(v=>[v.engine,v.observation.hostVersion]))};
	}
	return out;
}

/**
 * Keep the installed checked-record acceptance as an independently validated prerequisite.
 *
 * @param ledger - Candidate ledger pins.
 * @param read - Read original compact receipt bytes.
 */
export function callbackProofBase(ledger,read)
{
	const pin=ledger.npmCheckedCallbacks?.[proofSuite];assert.ok(pin,"First admit the installed checked-record callback receipt");
	assert.equal(addNpmCheckedCells(new Map(),{...ledger,npmCheckedCallbacks: {[proofSuite]: pin}},read),20);
	const b=JSON.parse(read(proofBase));assert.equal(b.inputs["tests/fixtures/callback-checked-record-consumers/javascript.mjs"],proofCaller);
	return b;
}

/**
 * Accept only the proof positions established by this candidate and both original builds.
 *
 * @param exact - Previously qualified cell IDs.
 * @param ledger - Release pins.
 * @param read - Original receipt reader.
 */
export function addCallbackProofCells(exact,ledger,read)
{
	const pin=ledger.npmCallbackProof;if(!pin) return 0;
	const parent=callbackProofBase(ledger,read),b=read(proofName),r=JSON.parse(b);
	assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.parent,r.lean,r.caller,r.hosted],[1,proofName,corpusCandidate,sha256(read(proofBase)),proofLean,proofCaller,parent.hosted]);
	assert.deepEqual(r.rows.map(x=>x.route),["ordinary","reviewed"]);const ids=[];
	for(const [i,row] of r.rows.entries())
	{
		const p=parent.rows[i],t=row.typed;assert.deepEqual(row.contract,contract);
		assert.deepEqual([row.receipt,t.receiptSha256,t.component,t.runtime,t.declarationsSha256,t.compilerSha256,t.tsc,t.sourceSha256,t.result],[p.receipt,p.receipt,p.component,p.runtime,p.typed.declarationsSha256,p.typed.compilerSha256,p.typed.tsc,typedProof,result]);
		for(const h of [row.manifest,t.emittedSha256]) assert.match(h,/^[a-f0-9]{64}$/u);assert.match(t.node,/^v22\.\d+\.\d+$/u);
		assert.deepEqual(Object.keys(row.passes).sort(),["first","second"]);
		for(const [pass,x] of Object.entries(row.passes))
		{
			assert.equal(x.report,parent.originals[pass].checks.report);assert.deepEqual(Object.keys(x.browsers).sort(),profiles);
			for(const y of Object.values(x.browsers))
			{assert.match(y.sha256,/^[a-f0-9]{64}$/u);assert.deepEqual(Object.keys(y.versions).sort(),engines);for(const version of Object.values(y.versions)) assert.match(version,/^\d+(?:\.\d+)+$/u);}
		}
		for(const host of npmContractProfiles) for(const pos of contract.positions) ids.push([host,"proof",i?"reviewed-ir":"ordinary-source",pos].join("/"));
	}
	assert.equal(new Set(ids).size,20);assert.ok(ids.every(id=>!exact.has(id)));
	for(const id of ids) exact.set(id,{evidence: proofName,voComment: pin.voComment});return ids.length;
}
