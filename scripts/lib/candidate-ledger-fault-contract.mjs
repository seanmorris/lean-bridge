/** @file Four import-order and propagation cases distinguish typed recovery from terminal faults. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {ledgerPackage} from "./candidate-ledger-contract.mjs";
export const faultDigest="13ff90868ddcb9a22825ebe19bca7ba32dc23817cabc50d06090719342d77c85";
export const faultRequests=["io-first","owned-first"].flatMap(order=>[false,true].map(propagate=>({order,propagate,integrity: faultDigest,ioName: ledgerPackage,ownedName: "owned-aggregates"})));
const outcome=({order,propagate})=>({order,propagate,checks: 23,counterBeforeTrap: 4,healthyFinishes: 8,finishesAfterTrap: 0});
export const faultOutcomes=faultRequests.map(outcome);
export const typedFaults=faultOutcomes.map(common=>({common,entries: 1,rejected: true}));
export const reactFaults=faultOutcomes.map(common=>({common,labels: ["Run","Runtime retired","Peer update refused"]}));
export const workerFaults={workers: faultOutcomes,parentCounter: 24};
/**
 * Open the tiny diagnostic that also appears in the original hosted evidence. It is a test
 * input, not an alteration to the application's Wasm or the shared runtime.
 *
 * @param source - Original candidate fault.c bytes.
 */
export async function diagnosticBytes(source)
{
	const info=JSON.parse(await readFile(new URL("../../tests/fixtures/candidate-npm-consumers/ledger-fault.json",import.meta.url)));
	assert.equal(sha256(source),info.sourceSha256);assert.equal(info.sourceSha256,"a2bae7c9990e61fa15d2d168f716312f3a55afcf3d3fa8c53f6455a85c84dc9a");
	const bytes=Buffer.from(info.base64,"base64");assert.equal(bytes.toString("base64"),info.base64);
	assert.deepEqual([info.bytes,bytes.length,info.sha256,sha256(bytes)],[283,283,faultDigest,faultDigest]);return bytes;
}
/**
 * Ensure the observations cover every order, an exception swallowed by the application,
 * a propagated exception, peer retirement, and an unaffected worker parent.
 *
 * @param host - Node and emitted TypeScript calls before and after relocation.
 * @param browsers - Full browser observations if this is the hosted run.
 * @param nodeOnly - Explicitly allow a local replay without browser evidence.
 */
export function checkLedgerFaults(host,browsers,nodeOnly=false)
{
	for(const sample of [host.first,host.moved]) assert.deepEqual(sample,{node: faultOutcomes,typescript: typedFaults});
	for(const k of ["emitted","compiler"]) assert.match(host[k],/^[a-f0-9]{64}$/u);
	assert.match(host.node,/^v22\.\d+\.\d+$/u);assert.match(host.typescript,/^Version \d+\.\d+\.\d+$/u);
	if(nodeOnly)
	{assert.equal(browsers,undefined);return;}
	assert.ok(browsers,"hosted retirement requires observations from all three engines");
	assert.deepEqual(Object.keys(browsers).sort(),["chromium","firefox","webkit"]);
	for(const b of Object.values(browsers))
	{
		assert.match(b.version,/^\d+(?:\.\d+)+$/u);
		assert.deepEqual(b.page,faultOutcomes);assert.deepEqual(b.react,reactFaults);assert.deepEqual(b.worker,workerFaults);
	}
}
