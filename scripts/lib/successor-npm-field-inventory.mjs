/** @file Bind all five separately replayed field packages to their original uploads and the installed corpus runtime. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {namedFieldPositions} from "./successor-npm-field-positions.mjs";

export const fieldReceiptPins={
	compounds: ["f6a293e0a00b3b94380e58fa5f5229d6bae8b26828ad946172fd9368d4c73826",16606905065,6913922,"18f5a1339f9d4dcda8dda657398d3eb0880587b6e7baffac6d010d9e61f9ff14"]
	, lists: ["9c1afbb54126cd8df390167bf63c91dfa37e67385c423477d5a530ff5056a539",16606388111,6859755,"e0546f39e9dbd28e767dddc366c1c9dc4829d5e9401db1a67ac249b68d4ca432"]
	, aliases: ["1d5a2f7feeb7063104d405402fb952186e1412ef2e661acc46af1c3e374d5b87",16606911721,6832803,"249494aae77a623fc32340e0b3bb221a9003e5a02a7de1944acbcf4898c84e2f"]
	, variants: ["46ea44dc83a208a92fe5d2901830bee48ce87e4b598de7f9732446d002be0130",16607296497,6812924,"7e0b9694641b123ca0126acec1a89c344402826026ce00f1d6bb209076a03787"]
	, recursive: ["eb53a3a139a35ae45da593a4cbd0fe197f2af603395bfcd8a3c5c3e6a49d9e3c",16607731001,6832705,"574f926d7477146e80fa8606c0c4eb9009d0828b0eec8b38f29876188d883429"]
};
/**
 * Match the archive, job log and shared runtime before deriving positions from observed calls.
 *
 * @param suite - Expected independently uploaded package.
 * @param r - Receipt authenticated by its pinned digest.
 * @param corpus - Independently authenticated fixed-product npm corpus.
 */
export function inventoryFieldPositions(suite,r,corpus)
{
	const [,upload,bytes,zip]=fieldReceiptPins[suite],h=r.hosted;
	assert.deepEqual([r.suite,r.product,h.run,h.job,h.conclusion,h.upload,h.bytes,h.digest],[suite,corpus.product,48947402605,150546354585,"success",upload,bytes,"sha256:"+zip]);
	assert.equal(r.log,"8c51d46166a0e957f280bc0c580120e22f80a61ac1229c2ac0640bc731a77007");
	const anchor=corpus.documents["npm-direct-corpus"].results.records;
	assert.deepEqual(r.checked.rows.map(v=>[v.path,v.facts.runtime]),anchor.map(v=>[v.path,v.runtime]));
	const ids=namedFieldPositions(r);assert.equal(ids.length,suite==="compounds"?30:10);return ids;
}

/**
 * Link each new named install to the repaired runtime and compare its package and caller with the earlier release.
 *
 * @param r - Independently replayed original release and field callers.
 * @param earlierRaw - Earlier product's receipt for precisely the same field suite.
 * @param parentRaw - Repaired product's independently verified core corpus archive identities.
 */
export function compareRepairedFieldDeliveries(r,earlierRaw,parentRaw)
{
	const suite=r.suite;assert.ok(Object.hasOwn(fieldReceiptPins,suite));
	assert.equal(sha256(earlierRaw),fieldReceiptPins[suite][0]);assert.equal(sha256(parentRaw),"198317ec5df2218aefc90cca0adad4ff407be4a93b54c4f07eb538c2d8b22438");
	const old=JSON.parse(earlierRaw),parent=JSON.parse(parentRaw);assert.equal(r.product,parent.product);
	namedFieldPositions(r,true);namedFieldPositions(old);
	const anchor=parent.documents["npm-direct-corpus"].results.records;
	assert.deepEqual(r.checked.rows.map(v=>[v.path,v.facts.runtime]),anchor.map(v=>[v.path,v.runtime]));
	const rows=[];
	for(const [i,row] of r.checked.rows.entries())
	{
		const previous=old.checked.rows[i];assert.equal(previous.path,row.path);
		const input=record=>({...record.checked.rows[i].facts,sources: record.checked.sources,result: record.checked.rows[i].result});
		const a=input(old),b=input(r);assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());
		rows.push({route: row.path,earlierComponent: a.component,repairedComponent: b.component,changed: Object.keys(b).filter(k=>canonicalJson(a[k])!==canonicalJson(b[k])).sort()});
	}
	return {earlierProduct: old.product,earlierUpload: old.hosted.upload,repairedBuild: parent.hosted.artifact.id,rows};
}
