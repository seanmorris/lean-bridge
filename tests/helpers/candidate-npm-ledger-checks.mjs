/** @file Controls for independent Ledger observations and release-local source binding. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkLedgerHosts,common,ledgerTyped,ledgerUI} from "../../scripts/lib/candidate-ledger-contract.mjs";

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
