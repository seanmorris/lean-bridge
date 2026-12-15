/** @file Validate the independent JVM recursive-value builds. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkRecursiveJvmBuilds,recursiveJvmControl} from "../scripts/lib/repaired-jvm-recursive-builds.mjs";

test("each recursive Maven capture must match its own release, author route and fresh directories",async()=>{
	const control=await recursiveJvmControl(),roots=new Set();
	for(const row of control.routes)
{
		const config={test: row.route},captures=["first","second"].map(pass=>({
			pass,route: row.route
			, author: sha256(row.route+pass+"author")
			, output: sha256(row.route+pass+"output")
			, config: sha256(canonicalJson(config))
			, cache: {policy: "off",directory: null}
			, tree: row.tree
			, binding: row.binding
			, runtime: row.runtime
			, receipt: row.receipt
			, review: row.route==="reviewed"?control.reviewSha:null
			, archives: {"structured-1.0.0.jar": row.archive,"structured-1.0.0.pom": row.pom}}));
		checkRecursiveJvmBuilds(captures,row,control,config,roots);
		assert.throws(()=>checkRecursiveJvmBuilds(captures,row,control,config,roots));
		for(const change of [
			v=>v.pop(),v=>{v[1].author=v[0].author;},v=>{v[0].cache.policy="read";}

			, v=>{v[0].archives["structured-1.0.0.jar"]=row.pom;}
			, v=>{v[1].config=row.tree;}
			, v=>{v[0].review=row.binding;}]){
			const copy=structuredClone(captures);change(copy);assert.throws(()=>checkRecursiveJvmBuilds(copy,row,control,config));
			}
}
	assert.equal(roots.size,8);
});
