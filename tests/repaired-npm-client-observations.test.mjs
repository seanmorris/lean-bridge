/** @file A green build or one working browser cannot substitute for the required downstream installs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {corpusBrowserEntries} from "../scripts/lib/repaired-npm-corpus-browser.mjs";
import {checkNamedCorpusRow} from "../scripts/lib/repaired-npm-client-observations.mjs";

const historical=async name=>{
	const path="docs/evidence/successor-c601940/"+name;
	return JSON.parse(await readFile(new URL("../"+path,import.meta.url)).catch(e=>{
		if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+path],{maxBuffer: 1<<20});
	}));
};
test("reject missing worker/React observations, incorrect inputs, changed Wasm, and a manually named runtime",async()=>{
	const parent=await historical("npm-corpus-hosted.json"),field=await historical("npm-aliases-fields-hosted.json");
	const route="ordinary-source",suite="records",d=parent.documents,p=d["npm-report-records"].runs[0],orig=d["npm-direct-corpus"].results.records[0];
	const {path,...ts}=d["npm-strict-records"].routes[0];assert.equal(path,route);
	const facts={component: orig.component,runtime: orig.runtime,receipt: orig.receipt,binding: p.receipt.bindingIrSha256,sourceTree: p.receipt.source.treeSha256,declarations: ts.declarationsSha256,runtimeIdentity: ts.resolved.packages["@lean-bridge/runtime"].version.split(".").at(-1),core: sha256("control core"),wasm: sha256("control component")};
	const source='import { checkRecords as check } from "./original.mjs";\nexport const executeCorpus = (_request,api) => check(api);\n';
	const request={module: suite,profile: "node-javascript",route};
	const runner='import * as api from "records";import {executeCorpus} from "./javascript.mjs";console.log(JSON.stringify(executeCorpus('+JSON.stringify(request)+',api)));\n';
	const js={node: ts.node,observation: orig.result,runner: sha256(runner),relocated: true,resolved: ts.resolved};
	const browsers={};for(const kind of ["plain","react"])
{
		const ui=kind==="react",ref=field.checked.calls[route].profiles["browser-react"],framework=ui?ref.browser.framework:[];
		const resolved=structuredClone(ts.resolved);
		for(const {name} of framework)
{
			resolved.packages[name]=ref.resolved.packages[name];
			if(ref.resolved.direct[name])resolved.direct[name]=ref.resolved.direct[name];
}
		const first=Object.fromEntries(p.browsers.map(b=>[b.engine,{version: b.version,observations: ui?{react: b.result.react}:{page: b.result.page,worker: b.result.worker}}]));
		browsers[kind]={first,relocated: structuredClone(first),entry: sha256(corpusBrowserEntries(suite,kind).entry),framework,resolved,assets: [facts.core,facts.wasm].sort()};
}
	const row={suite,route,facts,calls: {source: sha256(source),original: orig.consumerSha256,profiles: {"node-javascript": js,"node-typescript": ts},browsers}};
	checkNamedCorpusRow(parent,row,facts);
	for(const change of [
		c=>{delete c.browsers.plain.relocated.webkit.observations.worker;}
		, c=>{c.browsers.react.first.firefox.observations.react={};}
		, c=>{c.browsers.react.entry=c.browsers.plain.entry;}
		, c=>{c.browsers.react.assets.pop();}
		, c=>{c.profiles["node-javascript"].resolved.direct["@lean-bridge/runtime"]="*";}
		, c=>{c.profiles["node-typescript"].sourceSha256=facts.core;}
		, c=>{c.original=facts.runtime;}
	]){
		const bad=structuredClone(row);change(bad.calls);assert.throws(()=>checkNamedCorpusRow(parent,bad,facts));
	}
	assert.throws(()=>checkNamedCorpusRow(parent,{...row,route: "reviewed-ir"},facts));
	assert.throws(()=>checkNamedCorpusRow(parent,row,{...facts,wasm: facts.core}));
});
