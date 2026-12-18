/** @file Check the Maven builds for nested records. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {nestedMavenControl,nestedMavenRoutes} from "../scripts/lib/nested-maven-controls.mjs";
import {checkNestedMavenPair} from "../scripts/lib/repaired-nested-maven-builds.mjs";
test("JVM nested controls keep four separate releases at the same coordinate and reject missing or reused evidence",async()=>{
	const seen=new Set(),trees=new Set(),receipts=new Set(),sites=new Set();
	for(const key of nestedMavenRoutes)
{
		const [route,...tail]=key.split("-"),mode=tail.join("-"),row=await nestedMavenControl(route,mode),{build: b,author: a}=row;
		assert.ok(!trees.has(a.tree)&&!receipts.has(b.receiptSha256));trees.add(a.tree);receipts.add(b.receiptSha256);
		const current=structuredClone(row),captures=["first","second"].map(pass=>({
			pass,route,mode,author: sha256(key+pass+"in"),output: sha256(key+pass+"out")
			, cache: {policy: "off",directory: null}
			, config: a.config
			, review: a.review
			, tree: a.tree
			, binding: b.bindingIrSha256
			, runtime: row.runtime
			, receipt: b.receiptSha256
			, model: b.modelSha256
			, compiled: b.compiledSha256
			, archives: Object.fromEntries(Object.entries(b.archives).map(([p,h])=>[basename(p),h]))}));
		checkNestedMavenPair(captures,current,row,seen);
		for(const profile of ["java","kotlin"])for(const p of row.clients[profile].positions)sites.add([profile,route,p].join("/"));
		for(const edit of [c=>c.pop(),c=>c[1].output=c[0].author,c=>c[0].cache.policy="use",c=>c[1].mode="other",c=>delete c[0].archives["nestedcheckedrecords-1.0.0.pom"],c=>c[0].model=c[0].compiled])
{
			const bad=structuredClone(captures);edit(bad);assert.throws(()=>checkNestedMavenPair(bad,current,row));
}
		for(const edit of [r=>delete r.clients.kotlin,r=>r.clients.java.stdout="success",r=>r.author.tree=b.bindingIrSha256])
{
			const bad=structuredClone(current);edit(bad);assert.throws(()=>checkNestedMavenPair(captures,bad,row));
}
}assert.deepEqual([seen.size,trees.size,receipts.size,sites.size],[16,4,4,20]);
});
