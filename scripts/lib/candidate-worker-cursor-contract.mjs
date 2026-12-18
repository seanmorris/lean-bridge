/** @file Validate the concrete Lean open, pull and close declarations behind an installed worker stream. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
/**
 * Validate the checked worker cursor contract against the requested signatures.
 *
 * @param ir - Public binding IR for this author route.
 * @param evidence - Recorded producer observations.
 * @param options - Cursor declarations and expected argument positions.
 * @param options.specs - Expected cursor signatures.
 * @param options.flagArgument - Argument carrying the cursor flag.
 * @param options.review - Reviewed binding input.
 */
export function checkedWorkerCursorContract(ir,evidence,{specs,flagArgument,review})
{
	const box={kind: "named",id: "host:meter.Box"},leased={type: box,ownership: "lease",lifetime: {anchor: null,scope: "explicit"}};
	assert.deepEqual(evidence.selection.asyncIterators,specs);
	const sites=specs.map((protocol,i)=>{
		const name=protocol.open,m=ir.declarations.filter(d=>d.source.declaration===name);assert.equal(m.length,1);
		const [d]=m,x=d.source.extensions,err="error:AsyncStep."+name;
		assert.deepEqual([d.id,d.source.producer,d.resultMode,x["lean-lang.org/effect"],x["lean-bridge.dev/pull-protocol"]],["lean:"+name,"lean","async-iterator","BaseIO",protocol]);
		assert.deepEqual(d.parameters.map(p=>p.type),!i&&flagArgument?[box,{kind: "primitive",name: "bool"}]:[box]);assert.deepEqual(d.result,leased);
		assert.deepEqual(d.failure,{errors: [err],mode: "declared",unexpected: "poison-runtime"});
		assert.deepEqual(ir.errors.filter(e=>e.id===err).map(e=>e.payload),[i?null:box]);
		if(i)assert.equal(x["lean-bridge.dev/step-failure"],"IO.Error");else assert.deepEqual(x["lean-bridge.dev/step-error-payload-site"],leased);
		return {protocol,mode: d.resultMode,result: d.result,failure: d.failure};
	});
	assert.equal(sha256(canonicalJson(ir)),review);return sites;
}
