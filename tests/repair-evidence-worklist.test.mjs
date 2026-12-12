/** @file No frozen reference or previous product can satisfy a repaired installed case. */
import assert from "node:assert/strict";
import test from "node:test";
import {repairEvidenceWorklist} from "../scripts/lib/repair-evidence-worklist.mjs";

const old="rust/task/ordinary-source/result",both="rust/task/reviewed-ir/result",missing="php/record/reviewed-ir/field",fresh="php/record/ordinary-source/field";
const prior={[old]: ["b.json","a.json"],[both]: ["b.json"]},gaps=[{id: fresh,previousSources: []},{id: missing,previousSources: ["a.json"]}];
test("worklist identifies first witnesses separately from reusable earlier receipts",()=>{
	const rows=repairEvidenceWorklist(prior,gaps,[fresh,both]);
	assert.deepEqual(rows.earlierOnly,[{id: old,earlierReceipts: ["a.json","b.json"]}]);
	assert.deepEqual(rows.unverifiedOnBoth,[{id: missing,investigationHints: ["a.json"]}]);
	assert.deepEqual(rows.byProfile,{rust: {earlierOnly: 1,unverifiedOnBoth: 0},php: {earlierOnly: 0,unverifiedOnBoth: 1}});
	assert.deepEqual(rows.byShape,{task: rows.byProfile.rust,record: rows.byProfile.php});
	assert.deepEqual(repairEvidenceWorklist({},[gaps[0]],[]).unverifiedOnBoth,[{id: fresh,investigationHints: []}]);
});
test("ambiguous or unbound case identities cannot enter either queue",()=>{
	assert.throws(()=>repairEvidenceWorklist(prior,[...gaps,gaps[0]],[]));
	assert.throws(()=>repairEvidenceWorklist(prior,[...gaps,{id: old,previousSources: []}],[]));
	assert.throws(()=>repairEvidenceWorklist(prior,gaps,[old,old]));
	assert.throws(()=>repairEvidenceWorklist(prior,gaps,["unknown"]));
	assert.throws(()=>repairEvidenceWorklist({[old]: []},[],[]));
	assert.throws(()=>repairEvidenceWorklist({"not/a/case": ["a.json"]},[],[]));
});
