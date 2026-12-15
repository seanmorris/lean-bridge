/** @file Verify all four package-manager installations; do not infer one author route or host from another. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {envelopePins,envelopeSite} from "./lib/candidate-recursive-envelope.mjs";
import {copiedEngineIntegrity} from "./lib/candidate-zend-npm-install.mjs";
const [input,dest,...extra]=process.argv.slice(2);assert.ok(input && dest && !extra.length);
const root=await realpath(input),json=async path=>JSON.parse(await readFile(join(root,path)));
const fixture=n=>readFile(new URL("../tests/fixtures/candidate-zend-envelope/"+n,import.meta.url));
const caller=sha256(await fixture("consumer.php")),driver=sha256(await fixture("installed.mjs"));
const a="@lean-bridge-test/recursive-php-wasm",r="@lean-bridge/php-wasm-copied-runtime",c=a.slice(1);
const expected=[];
for(const strict of [true,false])for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])for(const host of ["Node","Chromium"])
	expected.push({host,mode,loading,strict,observed: "Envelope.tree: empty, depth 12, wrong field type rejected, recovery passed"});
const routes={};
for(const route of ["ordinary-source","reviewed-ir"])
{
	let first;
	for(const pass of ["first","second"])
	{
		const name=pass+"-"+route,build=await json(name+"/build.json"),q=await json("named-"+name+".json");
		for(const [k,v] of Object.entries(build))assert.deepEqual(q[k],v,k);
		assert.deepEqual([q.scope,q.candidate,q.route,q.sites,q.caller,q.driver],["php-wasm-recursive-field-named-install",corpusCandidate,route,envelopeSite,caller,driver]);
		assert.equal(q.review,route==="reviewed-ir"?envelopePins.review:null);
		assert.deepEqual(q.npm.direct,{[a]: "1.0.0"});assert.deepEqual(q.composer.direct,{[c]: "1.0.0"});
		const pkgs=q.npm.packages;assert.deepEqual(Object.keys(pkgs).sort(),[a,r,"php-wasm"].sort());
		assert.deepEqual(Object.keys(q.composer.packages).sort(),["brick/math",c].sort());
		assert.deepEqual([pkgs[a].archive,pkgs[r].archive,pkgs["php-wasm"].integrity],[q.archives.component,q.archives.runtime,copiedEngineIntegrity]);
		assert.deepEqual(pkgs[a].dependencies,{[r]: pkgs[r].version});assert.deepEqual(q.runs,expected);
		if(first)assert.deepEqual(q,first,"changed after relocation: "+route);else first=q;
	}
	routes[route]={
		receipt: first.receipt
		, tree: first.tree
		, source: first.source
		, review: first.review
		, archives: first.archives
		, npm: first.npm
		, composer: first.composer
		, executionCount: 2*expected.length
		, perBuildReport: sha256(canonicalJson(first))};
}
const o=routes["ordinary-source"],v=routes["reviewed-ir"];
assert.equal(o.source,v.source);assert.equal(o.archives.runtime,v.archives.runtime);
for(const k of ["component","api"])assert.notEqual(o.archives[k],v.archives[k]);
assert.notEqual(o.tree,v.tree);assert.notEqual(o.receipt,v.receipt);
await writeFile(resolve(dest),canonicalJson({
	candidate: corpusCandidate,scope: "recursive-field",sites: envelopeSite
	, caller,driver,builds: 4,executions: 64,routes}),{flag: "wx"});
console.log("4 relocated builds, 64 installed PHP calls; receipt, package bytes and observations agree within each route.");
