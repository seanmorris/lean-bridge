/** @file Check the hosted guarded record audit against complete, separately retained installed releases. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {repairedRecordInventory} from "../scripts/lib/repaired-npm-record-inventory.mjs";
const read=name=>readFileSync(new URL("../docs/evidence/"+name+".json",import.meta.url));
const repaired=name=>read("package-repair-f3376a0/npm-"+name);
const pins={
	"direct-proof": "1218f2c452e57f328b53d7833815a8b0443560936f6a9a72c8c8d05864169a6f"
	, "nested-records": "02462030d6f511183c8e06ef7159b1afc4f3095c3220610cff0b09b4e0617ca6"
};
for(const [suite,pin] of Object.entries(pins))
{
	test("guarded "+suite+" installs reproduce both archived five-host receipts",()=>{
		const raw=repaired(suite+"-process-audit"),audit=JSON.parse(raw);
		assert.equal(sha256(raw),pin);
		assert.equal(audit.suite,suite);
		const old=read("successor-c601940/npm-"+suite+"-hosted");
		const control=repaired(suite+"-install-control"),repair=repaired(suite);
		const {positions}=repairedRecordInventory(suite,old,control,repaired("original-corpus"),repair,new Set());
		assert.deepEqual(audit.records,{
			control: sha256(control),repair: sha256(repair)
			, positions: sha256(canonicalJson(positions))
		});
	});
}
