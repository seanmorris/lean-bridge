/** @file Preserve the original complete eighteen-export recursive wasm32 source and independent author snapshots without claiming fresh compiler or installed acceptance. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeRecursiveReviewedIr} from "./helpers/native-recursive-reviewed.mjs";
import {checkEnvelope} from "../scripts/lib/candidate-recursive-envelope.mjs";
import {zendEnvelopeHistory} from "../scripts/lib/candidate-zend-envelope-inputs.mjs";
test("the actual full wasm32 author inspection matches the independently accepted source, review, both original trees and public callers",()=>{
	const raw=readFileSync(new URL("./fixtures/repaired-zend-envelope/inputs.json",import.meta.url)),v=JSON.parse(raw),history=zendEnvelopeHistory();assert.equal(sha256(raw),"746448014c7a43708ef4ef01a85c01d8e1d2ef4b88c050a87716313e04391845");assert.equal(raw.toString(),canonicalJson(v));assert.equal(Object.keys(v.sources).length,13);assert.equal(v.sources["generated:Recursive.lean"],"69402eaba7ec7eddd53767782327f8aeaafb429ee160208a74e9fea5201a9c11");const review=nativeRecursiveReviewedIr();assert.equal(review.declarations.length,18);assert.equal(sha256(canonicalJson(review)),v.review);assert.equal(checkEnvelope(review).length,1);assert.equal(v.sources["verifier:candidate-zend-envelope/consumer.php"],history.caller);assert.equal(v.sources["verifier:candidate-zend-envelope/installed.mjs"],history.driver);for(const route of ["ordinary-source","reviewed-ir"])
	{
		const a=v.authors[route],old=history.routes[route];assert.equal(a.tree,old.tree);assert.equal(a.review,route==="reviewed-ir"?v.review:null);assert.equal(old.runtime,"36241aa79aea5270c22a19cbcd68212eb0edd5a76cbeaa5f6d33d1335ee87242");for(const h of [a.configuration,a.snapshot])assert.match(h,/^[a-f0-9]{64}$/u);
	}
});
test("source-only inspection keeps both original word-width substitutions, review filename and all source exports without invoking the compiler",()=>{
	const source=readFileSync(new URL("../scripts/lib/candidate-zend-envelope-inputs.mjs",import.meta.url),"utf8"),inspect=readFileSync(new URL("../scripts/inspect-zend-envelope-inputs.mjs",import.meta.url),"utf8");for(const text of ["value == 18446744073709551615","value == 4294967295","value == -9223372036854775808","value == -2147483648","reviewed.binding-ir.json","review.declarations.map(d=>d.source.declaration)"])assert.ok(source.includes(text));assert.ok(inspect.includes("prepareLakeDependencySnapshot"));assert.ok(inspect.includes("allowMissingLock: true"));assert.doesNotMatch(source+inspect,/buildCanonicalProject\(/u);
});
