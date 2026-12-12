/** @file Tie the component-only clients to both original npm builds, not to package names alone. */
import assert from "node:assert/strict";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {corpusPackages,npmCorpusClients} from "./candidate-npm-corpus.mjs";
import {checkFieldResolution} from "./successor-npm-field-positions.mjs";
import {npmCorpusClaims,repairedNpmLane} from "./successor-npm-corpus.mjs";
import {corpusBrowserEntries} from "./repaired-npm-corpus-browser.mjs";

const routes=["ordinary-source","reviewed-ir"],engines=["chromium","firefox","webkit"],rt="@lean-bridge/runtime";
const node=v=>assert.match(v,/^v22\.\d+\.\d+$/u);
/**
 * Compare one release's strict compiler, Node, plain page, worker and mounted React calls.
 *
 * @param parent - Authenticated producer and regenerated TypeScript receipt.
 * @param row - Actual independent consumer observations.
 * @param originalFacts - Member identities independently read from the corresponding original tarballs.
 */
export function checkNamedCorpusRow(parent,row,originalFacts)
{
	const {suite,route,facts,calls}=row,d=parent.documents,i=routes.indexOf(route);
	assert.ok(i>=0&&Object.hasOwn(corpusPackages,suite));assert.deepEqual(facts,originalFacts);
	const pkg=corpusPackages[suite][0],{check,outcome}=npmCorpusClients[suite],publicRun=d["npm-report-"+suite].runs[i];
	const orig=d["npm-direct-corpus"].results[suite][i],receipt=publicRun.receipt;
	const typed=(suite==="records"?d["npm-strict-records"].routes:d["npm-strict-callbacks"].results[suite])[i];
	assert.deepEqual([orig.path,publicRun.path,typed.path],[route,route,route]);
	assert.deepEqual([facts.component,facts.runtime,facts.receipt,facts.binding,facts.sourceTree,facts.declarations],
		[orig.component,orig.runtime,orig.receipt,receipt.bindingIrSha256,receipt.source.treeSha256,typed.declarationsSha256]);
	assert.deepEqual([orig.result,publicRun.result,calls.original],[outcome,outcome,orig.consumerSha256]);
	assert.deepEqual(Object.keys(calls.profiles).sort(),["node-javascript","node-typescript"]);
	const js=calls.profiles["node-javascript"],ts=calls.profiles["node-typescript"],{node: tsNode,...strict}=ts;
	const {path: typedRoute,node: referenceNode,...expected}=typed;
	node(js.node);node(tsNode);node(referenceNode);assert.equal(js.node,tsNode);assert.equal(typedRoute,route);assert.deepEqual(strict,expected);
	assert.equal(ts.relocated,true);assert.equal(js.relocated,true);assert.deepEqual(js.observation,outcome);
	checkFieldResolution(pkg,js.resolved,facts,[]);assert.deepEqual(js.resolved,ts.resolved);
	const source='import { '+check+' as check } from "./original.mjs";\nexport const executeCorpus = (_request,api) => check(api);\n';
	assert.equal(calls.source,sha256(source));
	const runner='import * as api from '+JSON.stringify(pkg)+';import {executeCorpus} from "./javascript.mjs";console.log(JSON.stringify(executeCorpus('+JSON.stringify({module: pkg,profile: "node-javascript",route})+',api)));\n';
	assert.equal(js.runner,sha256(runner));
	assert.deepEqual(Object.keys(calls.browsers).sort(),["plain","react"]);assert.notEqual(calls.browsers.plain.entry,calls.browsers.react.entry);
	for(const [kind,site] of Object.entries(calls.browsers))
	{
		const react=kind==="react";assert.equal(site.entry,sha256(corpusBrowserEntries(suite,kind).entry));assert.equal(site.framework.length,react?3:0);
		checkFieldResolution(pkg,site.resolved,facts,site.framework);
		for(const n of [pkg,rt])assert.deepEqual(site.resolved.packages[n],ts.resolved.packages[n]);
		assert.deepEqual(site.assets,[facts.core,facts.wasm].sort());assert.notEqual(facts.core,facts.wasm);
		assert.deepEqual(Object.keys(site.first).sort(),engines);assert.deepEqual(site.relocated,site.first);
		for(const engine of engines)
		{
			const original=publicRun.browsers.find(b=>b.engine===engine);assert.ok(original&&original.version);
			assert.deepEqual(site.first[engine],{version: original.version,observations: react?{react: outcome}:{page: outcome,worker: outcome}});
		}
	}
}
/**
 * Count only positions supported by both the original corpus and the named downstream installations.
 *
 * @param parent - Replayed producer with six strict TypeScript installs.
 * @param named - Report from the distinct first-attempt downstream job.
 * @param facts - Six independently reopened original archive member inventories.
 */
export function repairedNpmClientPositions(parent,named,facts)
{
	const lane=repairedNpmLane,h=parent.hosted;
	assert.deepEqual([parent.scope,parent.product,parent.verifier],["repaired-npm-original-corpus-before-named-clients",lane.artifactProduct,lane.verifier]);
	assert.deepEqual(h,parent.documents["npm-direct-corpus"].hosted);
	assert.deepEqual([named.schemaVersion,named.scope,named.product,named.producer],[1,"named-repaired-npm-corpus-clients",lane.artifactProduct,lane.verifier]);
	assert.deepEqual(named.hosted,{run: lane.run,job: lane.job,upload: h.artifact.id,digest: h.artifact.apiDigest,bytes: h.artifact.bytes,log: h.log});
	const keys=Object.keys(corpusPackages).flatMap(s=>routes.map(r=>s+"/"+r)).sort();
	assert.deepEqual(Object.keys(facts).sort(),keys);assert.deepEqual(named.rows.map(r=>r.suite+"/"+r.route).sort(),keys);
	for(const row of named.rows)checkNamedCorpusRow(parent,row,facts[row.suite+"/"+row.route]);
	const positions=npmCorpusClaims(parent,lane);assert.deepEqual(positions,parent.positions);
	assert.equal(new Set(named.rows.map(r=>sha256(canonicalJson(r.calls)))).size,6);return positions;
}

/**
 * Reconcile the two original jobs and the independent JS and TypeScript restores for each release.
 *
 * @param parentRaw - Exact independently verified producer receipt.
 * @param r - Replayed downstream receipt for that same upload.
 */
export function repairedNamedReceiptPositions(parentRaw,r)
{
	const parentHash=sha256(parentRaw);assert.equal(parentHash,"198317ec5df2218aefc90cca0adad4ff407be4a93b54c4f07eb538c2d8b22438");
	assert.deepEqual([r.scope,r.product,r.verifier,r.parent],["replayed-repaired-npm-named-consumers",repairedNpmLane.artifactProduct,"f0444189af20b2c3f46546c3be2188b5f5b17cf1",parentHash]);
	assert.deepEqual(r.hosted,{
		run: 48965325938
		, job: 150603676028
		, attempt: 1
		, upload: 16613043719
		, bytes: 7574
		, digest: "sha256:82cdbd0cd58fccd30c1f5a2ac90583895de228dd46ac5598ced9b2fcf4a6462c"
		, log: "dc2200efadac4df6bf2c4ce9f3e24ce97f2f2bf6b4650fa4faf4e0170a1166ff"
	});
	assert.equal(r.namedSha256,sha256(canonicalJson(r.named)));
	const ids=repairedNpmClientPositions(JSON.parse(parentRaw),r.named,r.facts);assert.deepEqual(r.positions,ids);
	assert.deepEqual(Object.keys(r.local).sort(),Object.keys(r.facts).sort());
	for(const {suite,route,calls} of r.named.rows)
	{
		const local=r.local[suite+"/"+route];assert.deepEqual(Object.keys(local).sort(),["node-javascript","node-typescript"]);
		for(const [profile,observed] of Object.entries(local))
		{
			const {node: hostedNode,...stable}=calls.profiles[profile];node(observed.node);assert.deepEqual(observed,{node: observed.node,hostedNode,comparison: sha256(canonicalJson(stable))});
		}
	}
	return ids;
}
