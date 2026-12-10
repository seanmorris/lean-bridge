/** @file Controls for the local iterator observation, which is not a passing package receipt. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {checkPullsReview,comparePullsLibraries,pullsTrace} from "../../scripts/lib/candidate-zend-pulls-check.mjs";

const bytes=readFileSync(new URL("../fixtures/candidate-zend-pulls/public.binding-ir.json",import.meta.url));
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
