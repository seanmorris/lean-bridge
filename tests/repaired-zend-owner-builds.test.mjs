/** @file Authenticate native PHP ownership builds. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareZendOwnerBuilds,zendOwnerBuildControl,zendOwnerBuildPair} from "../scripts/lib/repaired-zend-owner-builds.mjs";
test("owned PHP-Wasm builds require all primary and peer author pairs, actual cache-off responses and matching downstream calls",async()=>{
	const {rows: old}=await zendOwnerBuildControl(),rows=structuredClone(old);
	for(const [route,r] of Object.entries(rows))for(const role of ["primary","peer"])for(const [i,c] of r[role].captures.entries())
{
		c.author=sha256(route+role+i+"source");c.output=sha256(route+role+i+"out");c.cache={policy: "off",directory: null};
}
	compareZendOwnerBuilds(old,rows);assert.throws(()=>compareZendOwnerBuilds(old,old));
	for(const edit of [v=>v["ordinary-full"].calls.peerBrowser=v["ordinary-result-only"].calls.peerBrowser
		, v=>v["ordinary-full"].peer.captures.pop()
		, v=>v["reviewed-full"].primary.captures[1].output=v["ordinary-full"].peer.captures[0].output
		, v=>v["reviewed-full"].peer.captures[1].compiler="0".repeat(64)
		, v=>v["ordinary-result-only"].peer.captures[1].cache.policy="use"]){
		const bad=structuredClone(rows);edit(bad);assert.throws(()=>compareZendOwnerBuilds(old,bad));
		}
	const ref=old["reviewed-full"].primary,r=ref.receipt,p=r.profiles[0],response=(n)=>({
		cache: {policy: "off",directory: null}
		, configuration: {sources: {cachePolicy: "environment"}}
		, status: "ok"
		, command: "build"
		, mode: "execute"
		, exitCode: 0
		, selection: {allTargets: false,targets: ["php-wasm"]}
		, project: "/src/"+n
		, result: {
			targets: ["php-wasm"]
			, profile: p.id
			, source: r.source
			, output: "/out/"+n
			, configurationSha256: ref.config
			, bindingIrSha256: p.bindingIrSha256
			, runtimeIdentity: p.runtimeIdentity
			, packages: r.packages.map(a=>({role: a.role,name: a.name,version: a.version,ecosystem: a.ecosystem,...a.artifacts[0]}))}});
	const v={
		sourceUnchanged: true
		, independentlyRebuiltExactly: true
		, model: {sourceIdentity: {reviewedBindingIr: {sourceSha256: ref.review},sourceTreeSha256: r.source.treeSha256,exportConfigurationSha256: ref.config}}
		, verification: {status: "ok",command: "verify",result: {verified: true,receiptSha256: null,verificationType: "local-package-set"}}
		, packageSetReceipt: r
		, cliBuild: response("a")
		, repeatedCliBuild: response("b")};
	v.verification.result.receiptSha256=sha256(canonicalJson(r));
	const check=x=>zendOwnerBuildPair(x,true,true,new Set());assert.equal(check(v).captures.length,2);
	for(const edit of [
		b=>b.cliBuild.result.packages.pop()
		, b=>b.repeatedCliBuild.cache.policy="use"
		, b=>b.repeatedCliBuild.project=b.cliBuild.project
		, b=>b.repeatedCliBuild.result.packages[1].sha256="0".repeat(64)]){const bad=structuredClone(v);edit(bad);assert.throws(()=>check(bad));}
});
