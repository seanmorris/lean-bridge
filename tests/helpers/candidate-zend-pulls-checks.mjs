/** @file Controls for the local iterator observation, which is not a passing package receipt. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {checkPullsReview,comparePullsLibraries,pullsTrace} from "../../scripts/lib/candidate-zend-pulls-check.mjs";
import {checkPullsManifests,pullsInstallGraph} from "../../scripts/lib/candidate-pulls-install.mjs";
import {frozenPullsInstall,pullsInstallVerdict} from "../../scripts/lib/candidate-pulls-install-verdict.mjs";
import {copiedEngineIntegrity} from "../../scripts/lib/candidate-zend-npm-install.mjs";
import {beforeInstalledReleaseSource} from "./installed-release-source-history.mjs";

const bytes=readFileSync(new URL("../fixtures/candidate-zend-pulls/public.binding-ir.json",import.meta.url));
const receipt=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("requesting just the iterator component resolves its exact runtime and required interpreter peer",()=>{
	const rt="@lean-bridge/php-wasm-copied-runtime",name="php-wasm-ledger",v="0.0.0-copied1."+"1".repeat(64),registry="http://127.0.0.1:1234";
	const packages=[{name,version: "1.0.0",dependencies: {[rt]: v},peerDependencies: {"php-wasm": "0.1.0"}},{name: rt,version: v},{name: "php-wasm",version: "0.1.0"}].map((m,i)=>({m,name: m.name,version: m.version,sha: String(i).repeat(64),integrity: i===2?copiedEngineIntegrity:"test-"+i}));
	checkPullsManifests(packages);
	for(const bad of [{dependencies: {}},{peerDependencies: {"php-wasm": "*"}},{optionalDependencies: {extra: "1.0.0"}},{scripts: {install: "false"}}])
	{
		const changed=structuredClone(packages);Object.assign(changed[0].m,bad);assert.throws(()=>checkPullsManifests(changed));
	}
	const lock={lockfileVersion: 3,packages: {"": {dependencies: {[name]: "1.0.0"}}}};
	for(const p of packages)lock.packages["node_modules/"+p.name]={...p.m,integrity: p.integrity,resolved: registry+"/"+p.sha+".tgz",peer: p.name==="php-wasm"};
	assert.deepEqual(pullsInstallGraph(lock,packages,registry).direct,{[name]: "1.0.0"});
	for(const change of [x=>{x.packages[""].dependencies[rt]=v;},x=>{x.packages["node_modules/php-wasm"].peer=false;},x=>{x.packages["node_modules/"+rt].link=true;}])
	{
		const changed=structuredClone(lock);change(changed);assert.throws(()=>pullsInstallGraph(changed,packages,registry));
	}
});
test("64 successful calls cannot hide different archive bytes; two matching builds cannot hide a failed browser call",()=>{
	const {reports,sources}=JSON.parse(receipt("zend-pulls-named")),frozen=frozenPullsInstall(receipt);
	for(const [file,pin] of Object.entries(sources))
	{
		const current=readFileSync(new URL("../../"+file,import.meta.url));
		assert.equal(sha256(beforeInstalledReleaseSource(file,current,pin)),pin,file);
	}
	const pins=rows=>({routes: Object.fromEntries(["ordinary-source","reviewed-ir"].map(route=>[route,Object.fromEntries(["a","b"].map(p=>[p,rows[p+"-"+route].packageSet]))]))});
	assert.equal(frozen.installedRuns,64);assert.equal(frozen.status,"blocked");assert.equal(frozen.contributesInstalledRows,0);
	const stable=structuredClone(reports);
	for(const r of ["ordinary-source","reviewed-ir"])stable["b-"+r]={...structuredClone(reports["a-"+r]),pass: "b"};
	assert.equal(pullsInstallVerdict(stable,pins(stable)).status,"passed-local-check");
	for(const change of [
		x=>{delete x["b-reviewed-ir"];}
		, x=>{x["a-ordinary-source"].packageSet=x["a-reviewed-ir"].packageSet;}
		, x=>{x["b-reviewed-ir"].runs["Chromium/composer/lazy/true"]="wrong result";}
		, x=>{x["a-ordinary-source"].npm.direct["php-wasm"]="0.1.0";}
		, x=>{delete x["a-reviewed-ir"].composer.packages["brick/math"];}
	]){
		const changed=structuredClone(stable);change(changed);assert.throws(()=>pullsInstallVerdict(changed,pins(stable)));
	}
	const onlyOne=structuredClone(stable);onlyOne["b-reviewed-ir"].extension="f".repeat(64);
	assert.deepEqual(pullsInstallVerdict(onlyOne,pins(stable)).changed,{"reviewed-ir": ["extension"]});
});
test("reviewed PHP cursors separate yielded errors from factory and step errors",()=>{
	const api=checkPullsReview(bytes);
	const replies=api.declarations.find(d=>d.source.declaration==="Pulls.replies");
	replies.failure.errors.push("error:Step.Pulls.checked");
	assert.throws(()=>checkPullsReview(Buffer.from(JSON.stringify(api))));
});
test("two unequal extensions may differ only inside their single staging path",()=>{
	const sample=(root,end="end")=>Buffer.from("head\0/"+root+"/.lean-bridge-php-wasm-project-abcdef/php-wasm/runtime/include/lean/lean.h\0"+end);
	const left=sample("one"),right=sample("two");
	assert.equal(comparePullsLibraries(left,right).offset,5);
	assert.throws(()=>comparePullsLibraries(left,left));
	assert.throws(()=>comparePullsLibraries(left,sample("two","bad")));
	assert.throws(()=>comparePullsLibraries(left,Buffer.concat([right,right])));
});
test("local PHP iterator finding retains both reproducibility failures",()=>{
	const finding=JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/zend-pulls-local.json",import.meta.url)));
	assert.deepEqual(finding.trace,pullsTrace);
	for(const [key,file] of [["driver","candidate-zend-pulls/installed.mjs"],["program","candidate-zend-pulls/consumer.php"],["node","php-wasm-sync-io-probe/installed-node.mjs"]])
		assert.equal(finding.clients[key],sha256(readFileSync(new URL("../fixtures/"+file,import.meta.url))));
	assert.equal(Object.keys(finding.routes).length,2);
	for(const route of Object.values(finding.routes))
	{
		const [a,b]=route.builds;
		assert.equal(new Set(route.configurations).size,16);
		assert.notEqual(a.archives.component,b.archives.component);
		assert.equal(a.archives.api,b.archives.api);assert.equal(a.archives.runtime,b.archives.runtime);
		assert.notEqual(a.extension,b.extension);assert.notEqual(route.header.paths[0],route.header.paths[1]);
	}
});
