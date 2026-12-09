/** Supply a previously reviewed author input to the original installed acceptance, independent of its ordinary build. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {portableChecked} from "./candidate-portable-checked.mjs";

export const reviewPath="docs/evidence/php-wasm-entry-hosted-20261025/artifacts/0014/output/php-wasm-callback-entry-ci/callback-subtype/reviewed/api.binding-ir.json";
export function independentSubtypeReview(bytes) {
	assert.equal(sha256(bytes),portableChecked["callback-subtype"].review);
	const ir=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(ir));
	return ir;
}
export async function stageIndependentSubtypeHelper(cwd,file,review) {
	const raw=canonicalJson(review);
	independentSubtypeReview(Buffer.from(raw));
	const original=p=>JSON.stringify(pathToFileURL(join(cwd,p)).href);
	await writeFile(file,[
		"export {callbackSubtypeConfiguration,callbackSubtypeFixture} from "+original("tests/helpers/callback-subtype-fixture.mjs")+";",
		"import {reviewedContractDifference} from "+original("src/analyze/reviewed-source.mjs")+";",
		"import assert from 'node:assert/strict'; const reviewed=JSON.parse("+JSON.stringify(raw)+");",
		"export function callbackSubtypeReviewedIr(actual){assert.equal(reviewedContractDifference(reviewed,actual),null);return structuredClone(reviewed);}", ""
	].join("\n"),{flag:"wx"});
}
