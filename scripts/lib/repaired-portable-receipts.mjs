/** @file Bind the checked-callback ledger to the original first-attempt uploads and their independent replays. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {portableRepairPositions} from "./successor-portable-checked-positions.mjs";

export const repairedPortableReceipts={
	"callback-checked-record": {
		hash: "751a2fe49b4f3ea7ebae327dd7be920555368ff4572d248ddeb8720b6ad45441"
		, ordinary: [16610752988,154510378,"b16bc0bfce0b3e9fd35b5a4eee93f5cbe5ab39936d6ea42f3f32206bac17d9b2"]
		, reviewed: [16611067690,154589730,"c0938f89f4413f2a0e2ea1fb8f4df7a3002f0ee34e82b7824b83fa906d58c490"]
	}
	, "callback-subtype": {
		hash: "8b55b211a8bd5bbf8b137423d2d864d3acfc153923e8a3f0d0bb424b45a89b4e"
		, ordinary: [16611286150,154385098,"d9c2240299c8a06087b19b08a06684c967f17b86fe26a6a1169d184434991140"]
		, reviewed: [16611770099,154443055,"91ffda534d1733bfb4d08c2baccd595ce2c2ec6b6ee0557d17093764099d1745"]
	}
};
/**
 * Refuse other routes, uploads, or independently edited results even if their totals are identical.
 *
 * @param suite - Selected installed callback shape.
 * @param raw - Exact bytes of the independently reinstalled release observations.
 */
export function verifiedPortableRepairCases(suite,raw)
{
	assert.ok(Object.hasOwn(repairedPortableReceipts,suite));const pin=repairedPortableReceipts[suite];assert.equal(sha256(raw),pin.hash);
	const r=JSON.parse(raw);assert.equal(r.log,"1a7225fb8040d6134970ea1e82b0dad2c2f0a187d6969887c026b2f45c220662");
	for(const route of ["ordinary","reviewed"])
	{
		const a=r.uploads[route],[id,bytes,hash]=pin[route];assert.deepEqual([a.id,a.bytes,a.digest],[id,bytes,"sha256:"+hash]);
	}
	const ids=portableRepairPositions(suite,r);assert.deepEqual(r.positions,ids);return ids;
}
