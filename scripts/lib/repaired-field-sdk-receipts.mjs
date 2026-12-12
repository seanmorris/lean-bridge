/** @file Accept only original uploads that were separately reopened and exercised by installed consumers. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {compareRepairedFieldDeliveries} from "./successor-npm-field-inventory.mjs";
import {namedFieldPositions} from "./successor-npm-field-positions.mjs";
import {compareNativeSdkDeliveries} from "./repaired-callback-sdk-observations.mjs";
import {callbackRun,repairedCallbackJobs} from "./successor-callback-runs.mjs";

export const repairedFieldUploads={
	compounds: ["f4b5b076850b735c6b1b9b8bce20b800ca9c6effd9a1766d4055e5bbe2f257ba",16614684532,6913920,"81fb17a4de3ee49932714a39e7b878e3aec89cd97a8d2e218c1c71bf828a9e22"]
	, lists: ["9b148647f495031cf19b9df4f0846e596f39bfa1328687eb31e6a128ce640050",16615955770,6859754,"76936e92e65582a443aa12508a067f7b673dc04d095c7582384910097795241c"]
	, aliases: ["46dfa53b74747b24cb22f293b3a66491fa206dfb94ab685890d056f7f2cf4bb9",16615099875,6832801,"7518a771f1bc6aa938bd5bb092780ac0b0c7ff364dedaed2501ee57f4fccf1ca"]
	, variants: ["c828e86d787ca4c5b3c96337a353e2b68cfcc3c26d4860e2c029ccf696ad7f35",16616048443,6812921,"b07bfdc6e1993b55047f6a8961871de7ffc0f68ca077900ed3761d18214b2e7d"]
	, recursive: ["6721900d90d472879be4e62c73b70b1541f2a946a1c5433beb0855319e2ebb62",16616103582,6832708,"c81f9906690052984e131bbd50af75272db45d385f794fb522ef8cfe12b7726c"]
};
export const repairedSdkUploads={
	"cpp-callables": ["76c33f1f56cd5332e093ea253d7424053ede8fc78347d8e16948ba18cc73e39a",16616975075,106060957,"f0a8765df2e25afcbf3a6906b72bfb07cf670bcb99a6a4181d7c7c09ca990bcc","82c1110adce40a6384475ad7892a94f801e91510c964785a21e9666f55c085dc"]
	, "c-callables": ["3955d70a9ee6e5baaf3f51d192650fa3b030c42cea5a9f3c78eed46b6b91689e",16616947249,110159958,"e9dd698d96ce8590896ee3fd7454f202ac72362654713ee6a18542eefe2b286c","e30177dea7538fb7cd2cde82318083e59e540e668b052a4a0b7d823b2b6796f3"]
	, "cpp-structured-callables": ["01c2b837a786db8b30069004766453f08fc05eb8e5b26958fc18e964d512e785",16616739887,106760202,"44437cd2eaa770f34f535e72d1de891dbe053577c16587bd48b6b172de824251","fb12d2be091bcd0265c3a066109d2ccb3d47efcd0a09f8546e7be9aa8c3738e9"]
	, "c-structured-callables": ["31fcceaa70df74deec34b918217745f00d80b2f0422a35c4ee8d633cf74199c0",16618021474,110936200,"52d62d45a637423a82141cbde89b8bde6875486fba9247d9d6d82d30b3882bd9","865ed284e09c0815163a41851db94fe59f4e50583bc3b49fb33e49fff94b7b36"]
};
const readReceipt=(pins,suite,raw)=>{
	assert.ok(Object.hasOwn(pins,suite));assert.equal(sha256(raw),pins[suite][0]);const r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.suite,suite);return r;
};
/**
 * Recompute the installed field positions against both the earlier package and the repaired runtime.
 *
 * @param suite - Name of the independently uploaded field package.
 * @param raw - Exact repaired release receipt.
 * @param earlier - Original receipt of the earlier product for this same suite.
 * @param corpus - Previously verified npm runtime and build identities.
 */
export function verifiedRepairedFieldCases(suite,raw,earlier,corpus)
{
	const r=readReceipt(repairedFieldUploads,suite,raw),[,upload,bytes,zip]=repairedFieldUploads[suite];
	assert.deepEqual(r.hosted,{run: 48967258329,job: 150609761689,attempt: 1,upload,bytes,digest: "sha256:"+zip,conclusion: "success",suiteConclusion: "success"});
	assert.equal(r.log,"5d00838927e995dc3d7db0862e379555ecba05bc46a14701aa792174e623d7bf");
	assert.deepEqual(r.deliveries,compareRepairedFieldDeliveries(r,earlier,corpus));
	const ids=namedFieldPositions(r,true);assert.equal(ids.length,suite==="compounds"?30:10);return ids;
}
/**
 * Recheck both relocated SDK interfaces and their selected libraries before counting a position.
 *
 * @param suite - SDK suite with an accepted independent replay.
 * @param raw - Original repaired receipt with fresh install observations.
 * @param earlier - Independently verified earlier SDK receipt.
 */
export function verifiedRepairedSdkCases(suite,raw,earlier)
{
	const r=readReceipt(repairedSdkUploads,suite,raw),[,upload,bytes,zip,log]=repairedSdkUploads[suite],lane=callbackRun("--repair");
	assert.deepEqual(r.hosted,{run: lane.runId,job: repairedCallbackJobs[suite],attempt: 1,upload,bytes,digest: "sha256:"+zip});
	assert.deepEqual([r.verifier,r.product,r.log],[lane.verifier,lane.product,log]);
	assert.deepEqual(r.deliveries,compareNativeSdkDeliveries(suite,earlier,r));return r.observedPositions;
}
