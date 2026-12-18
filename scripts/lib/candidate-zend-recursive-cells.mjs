/** @file Count wasm32 PHP callback boundaries once, independently of runtime, loading mode or caller strictness. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {corpusCandidate as candidate} from "./candidate-npm-corpus.mjs";
import {portableRecursiveContract} from "./candidate-portable-recursive.mjs";
const name="zend-recursive",hash=v=>sha256(canonicalJson(v)),routes=["ordinary-source","reviewed-ir"];
/**
 * Register verified positions for recursive PHP-Wasm callbacks.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addZendRecursiveCells(exact,ledger,read)
{
	const pin=ledger.zendRecursive;if(!pin)return 0;const raw=read(name),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	const {verifier,suite,test,rows}=r;assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,verifier,suite],[candidate,candidate,1,"installed-recursive-php-wasm-node-and-chromium","7c6b350cfc5662eaf8a7a21b8c84f6ff2709dc5d","php-wasm-recursive-callable-packages"]);
	assert.equal(test,r.inputs["tests/"+suite+".test.mjs"]);assert.equal(hash(r.inputs),"8daa60ba4659b5e050b48bf0c280604aac67fa30504976a51f22ceb4e3cf3c44");
	assert.deepEqual(r.hosted,pin.hosted);assert.deepEqual(r.hosted,{attempt: 1,bytes: 17469882,digest: "sha256:a9dccdbb25d30d6d97619d7159589620dd22764d1b1838a014ffde27aefaccb4",job: 148117630959,run: 48249962889,upload: 16259001986});
	assert.equal(r.log,pin.log);assert.equal(r.log,"9e682236fbee8e283787b710f78abaaf70793cc8daff081bfc275ea838971adc");
	assert.equal(r.comparison,pin.comparison);assert.equal(r.comparison,"2a04b5d6f58f34f551da9ef0d7d386933eb4a18a62a23c58ee24a4d25d7ee24b");assert.equal(hash({candidate,verifier,suite,test,rows}),r.comparison);
	assert.equal(hash(r.originals),"add54352dd8f752a12f49d0770788b19f2328a51822e6d0f7f6b1e620bbaf2f6");assert.equal(hash(r.tools),"f9c82ded122ec813581d9ef3402b6e311d446894e26ed45c5730af5577c7c1f2");
	assert.deepEqual(Object.keys(r.originals),["first","second"]);assert.deepEqual(rows.map(row=>row.path),routes);
	const calls=["node/embedded","node/composer","node/bundled","chromium/bundled"].flatMap(a=>["startup","lazy"].flatMap(b=>["weak","strict"].map(c=>[a,b,c].join("/"))));
	const expected=portableRecursiveContract(nativeRecursiveCallableReviewedIr()),keys=[];
	for(const row of rows)
	{
		assert.equal(row.tree,r.trees[row.path]);assert.deepEqual(row.contract,expected);assert.deepEqual(row.calls,calls);
		assert.equal(row.browser.executable,r.tools.chromium);assert.equal(row.browserRequests.length,4);assert.equal(Object.keys(row.libs).length,2);
		assert.deepEqual(Object.keys(row.packages),["api","component","runtime"]);
		assert.deepEqual([row.program.actualPhpBits,row.program.compiledLean,row.program.installedPackage,row.program.publicApiOnly,row.program.checks,row.program.rejections],[32,true,true,true,1130,388]);
		for(const p of Object.values(r.originals))assert.match(p.deployments[row.path],/^[a-f0-9]{64}$/u);
		for(const [shape,positions] of [["recursive",expected.recursive],["alias",["callback-parameter","callback-result"]]])for(const pos of positions)keys.push(["php-wasm",shape,row.path,pos].join("/"));
	}
	assert.notEqual(rows[0].packages.component.archive.sha256,rows[1].packages.component.archive.sha256);assert.deepEqual(rows[0].packages.runtime,rows[1].packages.runtime);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
