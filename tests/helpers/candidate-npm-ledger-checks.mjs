/** @file Controls for independent Ledger observations and release-local source binding. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkLedgerHosts,common,ledgerTyped,ledgerUI} from "../../scripts/lib/candidate-ledger-contract.mjs";
import {checkLedgerCompiler,checkLedgerSchedule} from "../../scripts/lib/candidate-ledger-replay.mjs";
import {addNpmBoundsEffects} from "../../scripts/lib/candidate-npm-bounds-effects-cells.mjs";
import {checkLedgerFaults,faultDigest,faultOutcomes,reactFaults,typedFaults,workerFaults} from "../../scripts/lib/candidate-ledger-fault-contract.mjs";
import {addLedgerFaultCells} from "../../scripts/lib/candidate-ledger-fault-cells.mjs";
import {checkLedgerPeerResults,faultClientSources,faultEntrySources} from "../../scripts/lib/candidate-ledger-fault-receipt.mjs";

const sample=()=>{
	const hash="a".repeat(64),facts={core: "b".repeat(64),wasm: "c".repeat(64)},assets=[facts.core,facts.wasm];
	const inputs={"tests/helpers/javascript-wasm-io-calls.mjs": hash};
	for(const name of ["consumer.mts","react.mjs","worker.mjs"]) inputs["tests/fixtures/javascript-ledger/"+name]=hash;
	const report={
		sources: {"calls.mjs": hash,"react.mjs": hash,"consumer.mts": hash,"worker.mjs": hash}
		, host: {node: common,typescript: ledgerTyped,relocated: true,emittedSha256: hash,compiler: hash,source: hash,tsc: "Version 5.9.3",nodeVersion: "v22.23.4"}
		, entry: hash
		, browsers: Object.fromEntries(["chromium","firefox","webkit"].map(e=>[e,{version: "123.4",page: {observed: common,assets},ui: {observed: ledgerUI,assets}}]))
	};
	return {report: structuredClone(report),facts,inputs};
};

test("a release needs the emitted typed caller, page, mounted React and a separate worker on all engines",()=>{
	const {report,facts,inputs}=sample();checkLedgerHosts(report,facts,inputs);
	for(const mutate of [
		o=>delete o.browsers.webkit
		, o=>delete o.browsers.chromium.ui.observed.worker
		, o=>{o.browsers.firefox.ui.observed.parentAfterWorker=3;}
		, o=>{o.host.typescript.branch=0;}
		, o=>{o.host.relocated=false;}
		, o=>{o.sources["calls.mjs"]="0".repeat(64);}
		, o=>{o.browsers.webkit.page.assets=["a".repeat(64),facts.core];}
	]) {
		const copy=structuredClone(report);mutate(copy);assert.throws(()=>checkLedgerHosts(copy,facts,inputs));
	}
});

test("the producer must finish two separate builds before running the clients for each route",()=>{
	const engines=["chromium","firefox","webkit"].map(s=>s+": verified Ledger in a page, mounted React and dedicated worker");
	const log=["ordinary","reviewed"].flatMap(r=>[r+" first: compile Ledger",r+" second: compile Ledger",r+": source-free installed clients",...engines]);
	const digest="a".repeat(64);log.push("verified Ledger comparison: "+digest);checkLedgerSchedule(log,digest);
	for(const missing of [0,1,5,6,7,11,12]) assert.throws(()=>checkLedgerSchedule(log.filter((_,i)=>i!==missing),digest));
	assert.throws(()=>checkLedgerSchedule([...log,log[0]],digest));assert.throws(()=>checkLedgerSchedule(log,"b".repeat(64)));
});

test("the compiler must identify each exact module and its reviewed author input",()=>{
	const h="a".repeat(64),author={"Ledger.lean": "b".repeat(64),"RubyIO.lean": "c".repeat(64),"lean-bridge.exports.json": h,"ledger.binding-ir.json": "d".repeat(64)};
	const meta={configurationSha256: h,reviewedSourceSha256: author["ledger.binding-ir.json"],metadata: {leanVersion: "4.32.2"},selection: {synchronousIO: true,exportModules: ["Ledger","RubyIO"]},interfaces: ["Ledger","RubyIO"].map(module=>({module,sourceSha256: author[module+".lean"],cSha256: h,oleanSha256: h,interfaceSha256: h}))};
	checkLedgerCompiler(meta,author);
	assert.throws(()=>checkLedgerCompiler({...meta,reviewedSourceSha256: null},author));
	assert.throws(()=>checkLedgerCompiler(meta,{...author,"RubyIO.lean": h}));
	assert.throws(()=>checkLedgerCompiler({...meta,interfaces: meta.interfaces.slice(0,1)},author));
});

test("no Ledger or Fin case can be admitted from a preflight or an unpinned run",()=>{
	assert.equal(addLedgerFaultCells(new Map(),{},()=>assert.fail("read unpinned fault report")),0);
	for(const name of ["npm-ledger","npm-fin-callbacks"])
	{
		const exact=new Map();assert.equal(addNpmBoundsEffects(exact,{},()=>assert.fail("read unpinned "+name),name),0);
		assert.equal(exact.size,0);
	}
});

test("terminal evidence must come from the accepted peer bytes, not just two plausible program outputs",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url);
	const parents=Object.fromEntries(["npm-ledger","npm-ticket"].map(k=>[k,JSON.parse(readFileSync(new URL(k+".json",dir)))]));
	const expected=Object.fromEntries(Object.entries(parents).map(([k,p])=>[k,{receipt: sha256(canonicalJson(p)),hosted: p.hosted}]));
	const sample={node: faultOutcomes,typescript: typedFaults},hash="b".repeat(64),verifier="a".repeat(40);
	const host={first: sample,moved: sample,emitted: hash,compiler: hash,typescript: "Version 5.9.3",node: "v22.23.4"};
	const browsers=Object.fromEntries(["chromium","firefox","webkit"].map(k=>[k,{version: "1.0",page: faultOutcomes,react: reactFaults,worker: workerFaults}]));
	const rows=parents["npm-ledger"].rows.map(({route,facts},i)=>{
		const t=parents["npm-ticket"].rows[i];
		return {route,receipts: [facts.receipt,t.receipt],archives: [facts.component.sha256,t.component,t.runtime],runtimeIdentity: t.runtimeIdentity,sources: faultClientSources,host};
	});
	const common={parents: expected,schemaVersion: 1,candidate: parents["npm-ledger"].candidate,verifier};
	const local={...common,scope: "npm-ledger-faults-node-only",rows};
	const hostedRows=rows.map((r,i)=>{
		const t=parents["npm-ticket"].rows[i],l=parents["npm-ledger"].rows[i].facts;
		return {...r,browsers,entry: faultEntrySources,wasm: [l.wasm,t.core,t.main,faultDigest].sort()};
	});
	const hosted={...common,scope: "installed-npm-ledger-faults",rows: hostedRows};
	checkLedgerPeerResults(hosted,local,parents,verifier);
	for(const alter of [
		r=>{r.rows[0].archives[1]="a".repeat(64);}
		, r=>{r.rows[1].wasm[0]="a".repeat(64);}
		, r=>{r.parents["npm-ticket"].hosted.upload++;}
		, r=>delete r.rows[0].browsers.firefox
		, r=>{r.rows[1].entry["ledger-fault-page.mjs"]=hash;}
	]) {
		const copy=JSON.parse(JSON.stringify(hosted));alter(copy);assert.throws(()=>checkLedgerPeerResults(copy,local,parents,verifier));
	}
});

test("terminal fault evidence needs every realm, both import orders, propagation choices and an unaffected worker parent",()=>{
	const sample={node: faultOutcomes,typescript: typedFaults},hash="a".repeat(64);
	const host={first: sample,moved: sample,compiler: hash,emitted: hash,typescript: "Version 5.9.3",node: "v22.23.5"};
	const reports=Object.fromEntries(["chromium","firefox","webkit"].map(k=>[k,{version: "1.0",page: faultOutcomes,react: reactFaults,worker: workerFaults}]));
	checkLedgerFaults(host,undefined,true);assert.throws(()=>checkLedgerFaults(host));checkLedgerFaults(host,reports);
	for(const mutate of [
		b=>delete b.webkit
		, b=>b.chromium.page.pop()
		, b=>b.webkit.react[0].labels.pop()
		, b=>{b.firefox.worker.parentCounter=20;}
		, b=>{b.chromium.page[2].finishesAfterTrap=1;}
	]) {
		const copy=JSON.parse(JSON.stringify(reports));mutate(copy);assert.throws(()=>checkLedgerFaults(host,copy));
	}
	assert.throws(()=>checkLedgerFaults({...host,moved: host.first.node},reports));
});

test("Fin credit is atomic and requires all four positions, post-failure recovery, all engines and both routes",()=>{
	const evidence=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url);
	const ledger=JSON.parse(readFileSync(new URL("ledger.json",evidence))),name="npm-fin-callbacks";
	const raw=readFileSync(new URL(name+".json",evidence)),exact=new Map();
	assert.equal(addNpmBoundsEffects(exact,ledger,()=>raw,name),40);
	assert.throws(()=>addNpmBoundsEffects(exact,ledger,()=>raw,name));
	for(const alter of [
		r=>r.rows.pop()
		, r=>r.rows[1].positions.pop()
		, r=>r.rows[1].node.observation.recovered.pop()
		, r=>delete r.rows[1].browsers["browser-react"].engines.webkit
		, r=>{r.rows[1].typed.relocated=false;}
		, r=>{r.hosted.job++;}
	]) {
		const r=JSON.parse(raw);alter(r);const b=Buffer.from(canonicalJson(r)),m=new Map();
		assert.throws(()=>addNpmBoundsEffects(m,{...ledger,npmFinCallbacks: {...ledger.npmFinCallbacks,sha256: sha256(b)}},()=>b,name));
		assert.equal(m.size,0);
	}
});

test("recoverable Ledger observations alone qualify only IO, on both routes, and reject an incomplete browser or source",()=>{
	const e=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),ledger=JSON.parse(readFileSync(new URL("ledger.json",e)));
	const name="npm-ledger",raw=readFileSync(new URL(name+".json",e)),m=new Map();assert.equal(addNpmBoundsEffects(m,ledger,()=>raw,name),10);
	for(const k of m.keys()) assert.ok(k.includes("/io/") && k.endsWith("/signature"));
	for(const alter of [
		r=>delete r.rows[1].consumers.browsers.webkit
		, r=>{r.rows[1].facts.runtime.sha256="0".repeat(64);}
		, r=>{r.rows[1].local.host.typescript.after=0;}
		, r=>delete r.rows[1].author["RubyIO.lean"]
	]) {
		const r=JSON.parse(raw);alter(r);const b=Buffer.from(canonicalJson(r)),empty=new Map();
		assert.throws(()=>addNpmBoundsEffects(empty,{...ledger,npmLedger: {...ledger.npmLedger,sha256: sha256(b)}},()=>b,name));
		assert.equal(empty.size,0);
	}
});
