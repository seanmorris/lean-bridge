/** @file An enclosing Subtype and a field are separate from the callback directions and from each other. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {repairedNpmCheckedCases} from "../scripts/lib/repaired-npm-checked-receipts.mjs";
const raw=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url));
test("five hosts exercise two callback packages and two distinct non-callback sites",()=>{
	const parent=raw("package-repair-f3376a0/npm-original-corpus.json"),all=new Set();
	for(const [suite,other,site] of [["callback-subtype","callback-checked-record","result"],["callback-checked-record","callback-subtype","field"]])
	{
		const receipt=raw("package-repair-f3376a0/npm-"+suite+".json"),earlier=raw("successor-c601940/npm-"+suite+"-hosted.json");
		const ids=repairedNpmCheckedCases(suite,receipt,earlier,parent);for(const id of ids)all.add(id);
		assert.equal(ids.filter(id=>id.split("/")[3]===site).length,10);
		assert.throws(()=>repairedNpmCheckedCases(other,receipt,earlier,parent));
		assert.throws(()=>repairedNpmCheckedCases(suite,receipt,parent,earlier));
		assert.throws(()=>repairedNpmCheckedCases(suite,earlier,earlier,parent));
	}
	assert.equal(all.size,80);
});
