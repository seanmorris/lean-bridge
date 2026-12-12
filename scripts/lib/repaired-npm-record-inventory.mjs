/** @file Count only record suites with an authenticated repaired upload and two independent sets of installs. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkRecordHistoricalControl,compareRepairedRecords} from "./repaired-npm-record-deliveries.mjs";
const log="d3b4824f60a782e5682434c3061af2a81467a4657694a156917a9c609cbf9f15";
const pins={
	"direct-proof": {raw: "9d8eed1c8e4dae501b09068e88888fb6788da68426393a128b535b33a1572cb1",control: "c8a99cf9757031e8d2d50338fa098775038f4a618e9eff2437927f398700f9c9",id: 16631460394,bytes: 3437707,zip: "2bd98c19b6c5df1c3369f008490a1b0bea62cce63c4881d8e9517ba0b04844d5"}
};
/**
 * Raw receipt pins are independent of the matrix derived from exercised public positions.
 *
 * @param suite - Distinct public package and callers.
 * @param previous - Earlier authenticated suite and observed source routes.
 * @param control - Fresh installs of the earlier packages.
 * @param corpus - Runtime identity from the repaired release corpus.
 * @param raw - Repaired receipt, including its independent named installs on all five hosts.
 * @param existing - Already credited repaired positions.
 */
export function repairedRecordInventory(suite,previous,control,corpus,raw,existing)
{
	assert.ok(Object.hasOwn(pins,suite));const p=pins[suite],r=JSON.parse(raw),h=r.hosted;
	assert.deepEqual([r.suite,sha256(raw),sha256(control),r.log,h.upload,h.bytes,h.digest],[suite,p.raw,p.control,log,p.id,p.bytes,"sha256:"+p.zip]);
	checkRecordHistoricalControl(previous,JSON.parse(control));const facts=compareRepairedRecords(previous,corpus,r);
	assert.ok(facts.positions.every(k=>!existing.has(k)));return facts;
}
