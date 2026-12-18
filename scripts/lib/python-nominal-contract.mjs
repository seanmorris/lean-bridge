/** @file Bind the full Python nominal API to its authenticated original models, not its constructor-free result projection. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
export const pythonNominalReviewHash="c681efea6ec29bdc9eaadbfe573c120560313b0fc6f5ba6a5d2e688bcadd6ece";
export const pythonNominalRuntime="f420bc0a5bd5720490e06c3acbb5ab1dd7823169edebe7d0a982fd576129c3a2";
const archive="archives/nominalprimitivesubtypes-1.0.0-py3-none-manylinux_2_38_x86_64.whl";
export const pythonNominalPins={
	ordinary: {tree: "734266d6a0fa561f12f10b3e35b492ab2764f37bcd868a8909c4dd138f16f6bc",config: "f0142ff1bb3fc16f9824ec539cb2aa8bde7ecc29e6a2d40578d15fbc4df3a19c",model: "39393b152760855770f0a6a130a795a4d924146b457fe7f01541a752a31090f9",binding: "e57eb5e477f6301ef18d2f092b4ed409e9330c2bdda10704d9649fae133e1c80",receipt: "f8f6b203d7f04bb98d6f5dc7b0e7dadf6771d7e2cc46c7c40b308d097d4b54e3",component: "031f03ecef537552193fefcf8556ad8320298f817fb384bcbdb8e462d3a512ed",archive: {path: archive,bytes: 51607078,sha256: "a1fa49ebc428a75ad47b95dec95e7a8fed28f290cf7a10c33ed0ed783da83e8f"}}
	, reviewed: {tree: "5fbdeeb350a76579879e3e84187dcd06aba570d1a85fbcbc5e3bfdfcbbff4cb6",config: "e4cea64b12ef1a6a0538dc68834d2fefcad8630aee3caec1c0875ef7bd8bf0e4",model: "ed5376436139084e30edf8f6d5aa75391dda6635a032aedcd36c0af5ca492947",binding: "57f4f68694b5fde616da68c56901071ce2dc80bf53f95f1e826a66f2520199f8",receipt: "a33b2c967493f21bcaba49b1a911c393f421669fc2aeeabc849c6a27a03c43f6",component: "3a0681367ccd8e1ca807d14c4656573cde4d3286b274420de36c391488e92257",archive: {path: archive,bytes: 51623983,sha256: "ddfbbf9f584ef1817d68ed900a93d43960bd22ed813fc82796233d88f90d4fef"}}
};
/** Read the original independently authored review, authenticated from its original hosted wheel records. */
export function pythonNominalReview()
{
	const raw=readFileSync(new URL("../../tests/fixtures/candidate-python-nominal/api.binding-ir.json",import.meta.url)),ir=JSON.parse(raw);assert.equal(sha256(raw),pythonNominalReviewHash);assert.equal(raw.toString(),canonicalJson(ir));return ir;
}
/**
 * Preserve the nineteen base types, directional constructors, nested nominal identities and original source authority.
 *
 * @param model - Actual compiled model from the release.
 * @param route - Ordinary or independently reviewed author.
 */
export function checkPythonNominalModel(model,route)
{
	const pin=pythonNominalPins[route];assert.ok(pin);const hash=v=>sha256(canonicalJson(v)),si=model.sourceIdentity;assert.equal(hash(model),pin.model);assert.equal(model.bindingIrSha256,pin.binding);assert.equal(hashBindingIr(model.bindingIr),pin.binding);assert.equal(reviewedContractDifference(pythonNominalReview(),model.bindingIr),null);assert.deepEqual([model.profile,model.pointerBits,model.byteOrder,model.schemaVersion],["native-library-v1",64,"little",route==="ordinary"?2:3]);assert.deepEqual([si.sourceTreeSha256,si.exportConfigurationSha256,si.extractorSha256,si.leanVersion,si.leanCompilerSha256],[pin.tree,pin.config,"d776536b3ca68e03ce751cc6ccb33c491da05d3cdbbe3a25b49dd5872030a96d","4.32.2","e8baaa71855a616dc351028f3ad2200051b0671f423a1696a100e809302d5550"]);assert.equal(si.lakeDependencies,undefined,"Preserve the original lock-absent invocation rather than inventing a Lake dependency record");assert.equal(si.reviewedBindingIr?.sourceSha256??null,route==="reviewed"?pythonNominalReviewHash:null);assert.equal(model.exports.length,14);assert.deepEqual(si.modules.map(m=>[m.module,m.source.sha256]),[["NominalPrimitiveSubtypes","1b82df85335f49de3dbfbef1d0070f42ecf83cd1896936a28b71de47af1994a9"]]);return model;
}
