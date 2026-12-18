/** @file Pin the original WIT callers and both independently authored binding models. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {compileCopiedWitModel} from "../../src/backends/wit/copied-model.mjs";
import {witCallableConsumer} from "../../tests/helpers/wit-callable-consumer.mjs";
import {witStructuredConsumer} from "../../tests/helpers/wit-structured-callable-fixture.mjs";
import {witCompoundConsumer} from "../../tests/helpers/wit-compound-fixture.mjs";
import {witCollectionConsumer} from "../../tests/helpers/wit-collection-fixture.mjs";
import {witSuites} from "./candidate-wit-corpus.mjs";
import {componentRecordSuites} from "./candidate-component-record-fields.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const witProduct="c668c046f43bbedf8744dc826828a4bc114862e1";
export const unifiedWitProduct="c601940973e36c37c08b118f29538180f435b2ae";
/**
 * Keep unqualified callers on the original evidence revision; no floating revisions.
 *
 * @param revision - Optional exact product SHA chosen before running the producer.
 */
export function selectWitProduct(revision=witProduct)
{
	assert.ok([witProduct,unifiedWitProduct,workshopPackageProduct].includes(revision),"Unknown WIT evidence revision");return revision;
}
/**
 * Select the immutable hosted producer, independently of the build environment.
 *
 * @param mode - Omit for the original receipt or select the unified candidate explicitly.
 */
export function witQualification(mode)
{
	assert.ok(mode===undefined||mode==="--unified","Unexpected WIT run selector");
	return mode===undefined
		? {product: witProduct,verifier: "040c82c3c50ca224b324c882fabb8bdc456e0970",runId: 48866862713,prefix: "ci/vo1224-successor-wit-sdk/"}
		: {product: unifiedWitProduct,verifier: "f63fbda68ebbd26802276e486e101bcde6b539b7",runId: 48880632401,prefix: "ci/vo1224-unified-wit-sdk/"};
}
export const witRoutes=["ordinary-source","reviewed-ir"];
const pins={
	"wit-callables": "e478c3a1fece1a589f961c12f59a19f77cc8e7e6e3b8986196f1e4d2efd9ea78"
	, "wit-structured-callables": "4ce84525c03cd69c841d0b128e07c10acd7f7e6fbe82d94bf161952364bab12f"
	, "wit-compounds": "3f777a642bd191769db19654ea37a97aabc1b2f1dbaad96f23b722dbc85fe7e5"
	, "wit-collections": "732ba18fc76e67e017a913057f73c73dc47dce2f1212508a0d452f35a800e1f6"
};
/**
 * Load the authenticated baseline for this named installed suite.
 *
 * @param suite - WIT corpus suite.
 */
export async function witReference(suite)
{
	assert.ok(Object.hasOwn(pins,suite));const id=suite==="wit-collections"?suite:"native-"+suite;
	const bytes=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url));
	assert.equal(sha256(bytes),pins[suite]);const original=JSON.parse(bytes),rows=original.rows??original.routes;
	assert.deepEqual(rows.map(r=>r.path),witRoutes);
	return {id,original,rows,options: witSuites[suite]??componentRecordSuites[suite]};
}
/**
 * Recover the exact source of the public guest caller.
 *
 * @param suite - Original suite.
 * @param ir - Authenticated binding model.
 */
export async function publicWitCaller(suite,ir)
{
	switch(suite)
	{
		case "wit-callables":return witCallableConsumer();
		case "wit-structured-callables":return witStructuredConsumer(compileCopiedWitModel(ir,{},{callables: true}));
		case "wit-compounds":return witCompoundConsumer();
		case "wit-collections":return witCollectionConsumer();
		default:throw Error("Unknown WIT suite: "+suite);
	}
}
