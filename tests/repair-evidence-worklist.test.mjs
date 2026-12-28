/** @file No frozen reference or previous product can satisfy a repaired installed case. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import "./helpers/npm-reference-tests.mjs";
import "./helpers/installed-reference-tests.mjs";
import "./helpers/installed-release-source-history-tests.mjs";
import "./helpers/installed-release-cli-tests.mjs";
import "./helpers/installed-release-negative-types.mjs";
import {checkMatrixReport} from "./helpers/consumer-matrix-report-checks.mjs";
import {withoutEvidenceFields} from "../scripts/lib/evidence-comparison.mjs";
import {referenceReview,repairEvidenceWorklist,requireInstalledMatrix} from "../scripts/lib/repair-evidence-worklist.mjs";

test("reference review matches exact installed IDs without promoting observations",()=>{
	const row=(id,state,observation=null)=>({
		id,observation,hostType: null,position: "result",requirement: "required"
		, stages: {analysis: {state: "passed"},installedExecution: {state}}
	});
	const ordinary="rust/task/ordinary-source/result",reviewed="rust/task/reviewed-ir/result";
	const proof="rust/proof/ordinary-source/result",parameter="rust/proof/ordinary-source/parameter";
	const cells=[
		row(reviewed,"limited","prior"),row(ordinary,"unreviewed")
		, {...row(proof,"unreviewed"),requirement: "required-erasure"}
		, {...row(parameter,"passed"),requirement: "required-erasure",position: "parameter"}
		, {...row("excluded","unreviewed"),requirement: "reviewed-exclusion"}
	];
	const before=structuredClone(cells);
	const index={cases: {audit: [reviewed,parameter]},originalCases: {runner: [ordinary]}};
	const result=referenceReview(cells,index);
	assert.deepEqual(cells,before);
	assert.deepEqual(result,referenceReview([...cells].reverse(),index));
	assert.equal(result.installed,3);
	assert.equal(result.pending,2);
	assert.equal(result.withoutObservation,1);
	assert.deepEqual(result.byGroup,{audit: 1,runner: 1});
	assert.deepEqual(result.rows.map(r=>[r.id,r.kind,r.observation]),[
		[ordinary,"originalCases",null],[reviewed,"cases","prior"]
	]);
	assert.deepEqual(result.rows[1].outstanding,{installedExecution: "limited"});
	const check=ids=>referenceReview(cells,{...index,originalCases: {runner: ids}});
	assert.throws(()=>check([ordinary,reviewed]),/Ambiguous process/u);
	assert.throws(()=>check([ordinary,proof]),/Unexpected process/u);
	assert.throws(()=>check(["rust/task/ordinary-source/field"]),/Missing process/u);
});

test("independent builds omit only the named local fields without mutating the evidence",()=>{
	const stable=record=>withoutEvidenceFields(record,"binaries","deployed");
	const sample=Object.freeze({binaries: "first",deployed: "/local",calls: {binaries: "linked",count: 2}});
	const moved={...sample,binaries: "second",deployed: "/moved"};
	assert.deepEqual(stable(sample),stable(moved));
	assert.deepEqual(stable(sample),{calls: sample.calls});
	assert.notDeepEqual(stable(sample),stable({...moved,extra: true}));
	assert.notDeepEqual(stable(sample),stable({...moved,calls: {...sample.calls,binaries: "changed"}}));
	assert.notDeepEqual(stable(sample),stable({...moved,calls: {...sample.calls,count: 1}}));
	for(const invalid of [null,undefined,[],false]) assert.throws(()=>stable(invalid));
});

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

test("the gate requires the exact current cells and keeps compiler refusals out of installed calls",()=>{
	const inventory={
		observations: [],profiles: [{id: "rust"}],paths: ["ordinary-source"]
		, shapes: [{id: "task",family: "effect"},{id: "proof",family: "proof"},{id: "omitted",family: "effect"}]
		, families: {effect: {positions: ["result"]},proof: {positions: ["parameter","result"]}}
		, baseline: {exclusions: [{profile: "rust",shape: "omitted"}]}
	};
	const parameter="rust/proof/ordinary-source/parameter",refused="rust/proof/ordinary-source/result";
	const check=(calls,controls)=>requireInstalledMatrix(inventory,calls,controls);
	assert.deepEqual(check([old,parameter],[refused]),{rust: {installed: 2,compilerOnly: 1}});
	assert.throws(()=>check([both,parameter],[refused]),/Missing repaired witnesses/u);
	assert.throws(()=>check([old,refused],[parameter]),/Missing repaired witnesses/u);
	assert.throws(()=>check([old,parameter,old],[refused]),/Duplicate installed/u);
	assert.throws(()=>check([old,parameter],[refused,refused]),/Duplicate compiler/u);
	assert.throws(()=>check([old,parameter,"rust/omitted/ordinary-source/result"],[refused]),/Unexpected installed/u);
	assert.throws(()=>check([old,parameter],[refused,parameter]),/Unexpected compiler/u);
});

test("every current position has its own repaired release witness",async()=>{
	// The archived candidate and successor define comparisons, never substitute coverage.
	// Keep the command path literal here: Core discovers its sparse inputs from the call.
	const result=JSON.parse(execFileSync(process.execPath,[
		"scripts/compare-package-repair-coverage.mjs"
		, "--check","--process-audits","--require-complete"
	],{
		cwd: new URL("../",import.meta.url),encoding: "utf8",maxBuffer: 4<<20
	}));
	assert.equal(result.needsRepairedEvidence,0);
	assert.equal(result.verifiedOnRepair,result.installable);
	assert.equal(result.processAuditIndex.unclassified,0);
	assert.deepEqual(result.processAuditIndex.overlaps,{});
	assert.equal(result.processAuditIndex.indexed+result.processAuditIndex.original,result.installable);
	assert.ok(result.installable>0&&result.compilerControlsVerifiedOnRepair>0);
	const totals=Object.values(result.profiles);
	assert.equal(totals.reduce((n,r)=>n+r.installed,0),result.installable);
	assert.equal(totals.reduce((n,r)=>n+r.compilerOnly,0),result.compilerControlsVerifiedOnRepair);
	await checkMatrixReport(result);
});
