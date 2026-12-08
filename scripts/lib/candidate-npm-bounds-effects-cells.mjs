/** @file Admit exact public Fin positions and synchronous Ledger IO; typed trap separation is a separate witness. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {dependentBrowsers,dependentPaths,engines} from "./candidate-dependent-contract.mjs";
import {fiveProducers} from "./candidate-five-origin.mjs";
import {checkLedgerHosts} from "./candidate-ledger-contract.mjs";
import {finOutcome,finPositions} from "./candidate-npm-fin-callbacks.mjs";
import {ledgerTrees,ledgerReviewDigest} from "./candidate-npm-ledger-author.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const hosts=["node-javascript","node-typescript",...dependentBrowsers],hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
const checkFiniteRoute=row=>{
	assert.deepEqual(row.positions,finPositions);
	assert.deepEqual(row.contract,{positions: finPositions,declaration: "lean:ReviewedCallbacks.three",callback: "bridge:Callbackab07c65d8a1ba94ea760",bound: "3"});
	for(const k of ["ir","binding","sourceTree","receipt","component","runtime","runtimeIdentity","core","wasm","declarations"]) hash(row[k]);
	assert.equal(row.source,"106744321884fd465e0dcbec4a887a2b7f0c7f5372e1f87dd6b38f501cd5250d");
	const {node,typed,browsers}=row;assert.deepEqual([node.observation,typed.result],[finOutcome,finOutcome]);
	assert.equal(node.relocated,true);assert.equal(typed.relocated,true);
	assert.match(node.node,/^v22\.\d+\.\d+$/u);assert.equal(typed.node,node.node);hash(node.runner);
	assert.deepEqual([typed.component,typed.runtime,typed.receiptSha256,typed.declarationsSha256],[row.component,row.runtime,row.receipt,row.declarations]);
	assert.equal(typed.sourceSha256,"a64d62e8c97d64ddba182c13bb0289acf0de1896885dc9bcf7627764acae703e");
	for(const k of ["compilerSha256","emittedSha256"]) hash(typed[k]);assert.match(typed.tsc,/^Version \d+\.\d+\.\d+$/u);
	assert.deepEqual(Object.keys(browsers).sort(),[...dependentBrowsers].sort());
	for(const [name,b] of Object.entries(browsers))
	{
		hash(b.digest);assert.deepEqual(Object.keys(b.engines).sort(),engines);
		for(const v of Object.values(b.engines)) assert.match(v,/^\d+(?:\.\d+)+$/u);
		assert.equal(b.phases,{"browser-javascript": 9,"browser-react": 30,"browser-worker": 12}[name]);
	}
};
const checkLedgerRoute=(r,inputs)=>{
	const {route,facts,local,consumers}=r;assert.equal(facts.route,route);
	assert.equal(facts.tree,ledgerTrees[route]);assert.equal(facts.review,route==="reviewed"?ledgerReviewDigest:null);
	for(const k of ["receipt","binding","core","wasm","runtimeIdentity","declarations"]) hash(facts[k]);hash(r.compiler);
	for(const k of ["component","runtime"])
	{hash(facts[k].sha256);assert.ok(facts[k].bytes>0);}
	assert.deepEqual(Object.keys(r.author).sort(),["Ledger.lean","RubyIO.lean","lakefile.toml","lean-bridge.exports.json","lean-toolchain",...route==="reviewed"?["ledger.binding-ir.json"]:[]].sort());
	for(const digest of Object.values(r.author)) hash(digest);
	assert.equal(r.author["Ledger.lean"],inputs["tests/fixtures/php-wasm-sync-io/Ledger.lean"]);
	if(route==="reviewed") assert.equal(r.author["ledger.binding-ir.json"],ledgerReviewDigest);
	checkLedgerHosts(consumers,facts,inputs);assert.deepEqual(local.sources,consumers.sources);
	assert.match(local.host.nodeVersion,/^v22\.\d+\.\d+$/u);
	assert.deepEqual({...local.host,nodeVersion: consumers.host.nodeVersion},consumers.host);
};
/**
 * Stage every host/route before changing the map. A repeat build or browser cannot multiply a cell.
 *
 * @param exact - Existing attributed inventory positions.
 * @param ledger - Candidate and independent receipt pins.
 * @param read - Read the admitted compact receipt.
 * @param name - The selected verified archive family.
 */
export function addNpmBoundsEffects(exact,ledger,read,name)
{
	assert.ok(["npm-ledger","npm-fin-callbacks"].includes(name));const fin=name==="npm-fin-callbacks";
	const pin=fin?ledger.npmFinCallbacks:ledger.npmLedger;if(!pin) return 0;
	const raw=read(name),r=JSON.parse(raw),origin=fiveProducers[name];assert.equal(raw.toString(),canonicalJson(r));
	assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,r.verifier],[corpusCandidate,corpusCandidate,1,"installed-"+name,origin.verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.conclusion,r.hosted.upload,r.hosted.digest],[origin.run,origin.job,1,"success",pin.upload,pin.digest]);
	assert.ok(Number.isSafeInteger(r.hosted.upload) && r.hosted.upload>0 && Number.isSafeInteger(r.hosted.bytes) && r.hosted.bytes>0 && r.hosted.bytes<=64*1024**2);assert.match(pin.digest,/^sha256:[a-f0-9]{64}$/u);
	hash(r.log);hash(r.comparison);assert.deepEqual([r.log,r.comparison],[pin.log,pin.comparison]);
	if(fin) assert.equal(sha256(canonicalJson(r.sources)),"8d9998a964ba7a7863ceb485893cee0028c1d18fbe0380666263454099fe756b");
	assert.deepEqual(r.rows.map(row=>row.route),fin?dependentPaths:["ordinary","reviewed"]);
	const keys=[];
	for(const [i,row] of r.rows.entries())
	{
		if(fin) checkFiniteRoute(row);else checkLedgerRoute(row,r.inputs);
		// The scalar/error caller does not trigger a guest trap. Do not credit EIO or the
		// named-error policy until retirement has been exercised on these exact packages.
		const cells=fin?finPositions.map(p=>["fin",p]):[["io","signature"]];
		for(const host of hosts) for(const [shape,position] of cells) keys.push([host,shape,dependentPaths[i],position].join("/"));
	}
	const [a,b]=r.rows.map(row=>fin?row:row.facts);
	for(const k of ["runtime","core","runtimeIdentity"]) assert.deepEqual(a[k],b[k],k);
	assert.notEqual(a.receipt,b.receipt);assert.notEqual(fin?a.sourceTree:a.tree,fin?b.sourceTree:b.tree);assert.notEqual(fin?a.component:a.component.sha256,fin?b.component:b.component.sha256);
	assert.equal(new Set(keys).size,fin?40:10);for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys) exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
