/** @file Keep historical coverage, candidate archive identity and dispatch scope distinct. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkCorpusTap,checkFieldOutcome,corpusCandidate,corpusPackages,fieldPackages } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { addDirectNpmSlices } from "../../scripts/lib/candidate-direct-npm-cells.mjs";
import { addNpmExportCells,inspectExportPositions } from "../../scripts/lib/candidate-npm-export-positions.mjs";
import { sha256 } from "../../src/capsule/node.mjs";

const run = (...args)=>execFileSync(process.execPath,["scripts/candidate-corpus-map.mjs",...args],{encoding: "utf8"});
test("historical join reconciles 4,760 distinct required cells across 17 consumers", () => {
	const s = JSON.parse(run("--summary"));
	assert.deepEqual(s.family,{primitive: 3230,collection: 1530});
	assert.equal(Object.keys(s.profiles).length,17);
	assert.ok(Object.values(s.profiles).every(n=>n===280));
	assert.equal(s.historicalSources,119); assert.equal(s.artifactEntries,555);
	assert.equal(s.distinctCandidateComponents,20);
	assert.deepEqual(s.componentMatches,[]); assert.deepEqual(s.sharedRuntimeMatches,[]);
	assert.deepEqual(s.firstNpmBatch.potentialCells,{primitive: 890,collection: 240});
	assert.deepEqual(s.firstNpmBatch.acceptedCells,{primitive: 890,collection: 240});
	assert.deepEqual(s.supplementalNpmExports,{primitive: 60,collection: 140});
	assert.deepEqual(s.completedJvmSuites,{primitive: 300,collection: 132});
	assert.deepEqual(s.supplementalNpmFields,{primitive: 0,collection: 70});
	assert.deepEqual(s.phpCorpus,{primitive: 88,collection: 58});
	assert.deepEqual(s.witCorpus,{primitive: 88,collection: 58});
	assert.deepEqual(s.phpWasmCorpus,{primitive: 156,collection: 68});
	assert.deepEqual(s.perlPrimitiveCorpus,{primitive: 152,collection: 0});
	assert.deepEqual(s.perlRecordFields,{primitive: 38,collection: 4});
	assert.equal(s.perlDirectCollectionExports,8);
	assert.deepEqual(s.unitCallbackSupplements,{java: 2,kotlin: 2,dotnet: 2,c: 2,cpp: 2});
	assert.deepEqual(s.structuredPayloadFields,{primitive: 16,collection: 4});
	assert.deepEqual(s.nativeRecordFields,{primitive: 60,collection: 4});
	assert.deepEqual(s.jvmRecordFields,{primitive: 68,collection: 4});
	assert.deepEqual(s.downstreamRecordFields,{primitive: 128,collection: 8});
	assert.deepEqual(s.componentRecordFields,{primitive: 94,collection: 6});
});

test("map links type, author route and position to the original consumer commands and archives", () => {
	const rows = run("--rows","node-typescript").trimEnd().split("\n").map(s=>JSON.parse(s));
	assert.equal(new Set(rows.map(r=>r.cell)).size,280);
	assert.equal(rows.filter(r=>r.candidateSlices.length).length,280);
	assert.deepEqual(rows.find(r=>r.cell==="node-typescript/char/ordinary-source/parameter").candidateSlices.map(s=>s.evidence),["npm-export-positions"]);
	const fields=rows.filter(r=>r.candidateSlices.some(s=>/^npm-installed-.*-fields$/u.test(s.evidence)));
	assert.equal(fields.length,14); assert.ok(fields.every(r=>r.cell.endsWith("/field")));
	const callbacks = rows.filter(r=>r.cell.endsWith("/callback-result") && r.references.includes("npm-callables-installed"));
	assert.equal(callbacks.length,38);
	assert.ok(callbacks.every(r=>r.firstNpmBatch));
	const source = JSON.parse(run("--sources","npm-callables-installed"));
	assert.ok(source.tests.includes("tests/component-callables.test.mjs"));
	assert.ok(source.artifacts.some(a=>a.path==="reviewed-ir/callables-1.0.0.tgz"));
});

test("export replay rejects a wrong direct type even when the callback and downstream type spelling agree",()=>{
	const dir = new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url);
	const read = name=>readFileSync(new URL(name+".json",dir)), evidence = JSON.parse(read("npm-export-positions"));
	const ledger = JSON.parse(read("ledger")), exact = new Map();
	addNpmExportCells(exact,ledger,read);
	assert.equal(exact.size,200); assert.ok([...exact.keys()].every(id=>/\/(?:parameter|result)$/u.test(id)));
	assert.throws(()=>addNpmExportCells(exact,ledger,read),/Overlapping/u);
	for(const row of evidence.results.callables)
	{
		const text = row.exports.map(e=>e.signature).join("\n"), prefix = row.path==="ordinary-source" ? "arg" : "value";
		const declarations = row.exports.map(e=>({
			name: e.method
			, parameters: [
				{name: prefix+"0",ownership: "copy",type: e.argument}
				, {name: prefix+"1",ownership: "borrow",type: {kind: "named",id: "bridge:"+e.signature.match(/Callback[0-9a-f]+/u)[0]}}
			]
			, result: {ownership: "copy",type: e.argument}
		}));
		assert.deepEqual(inspectExportPositions({declarations},text,"callables"),row.exports);
		for(const mutate of [
			d=>{d[0].parameters[0].type = {kind: "primitive",name: "string"};}
			, d=>{d[1].parameters[0].type = d[1].result.type = {kind: "primitive",name: "uint32"};}
			, d=>{d[2].parameters.reverse();}
			, d=>{d[0].result.ownership="borrow";}
			, d=>d.pop()
		]){
			const changed = structuredClone(declarations); mutate(changed);
			assert.throws(()=>inspectExportPositions({declarations: changed},text,"callables"));
		}
		assert.throws(()=>inspectExportPositions({declarations},text.replaceAll("string","number"),"callables"));
	}
});

test("direct npm credit rejects swapped handoffs, absent compiler rejections, missing shapes and edited browser originals",()=>{
	const dir = new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url);
	const read = name=>readFileSync(new URL(name+".json",dir)), ledger = JSON.parse(read("ledger"));
	const slices = ()=>new Map(["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"].map(k=>[k,[]]));
	for(const [name,edit] of [
		["npm-strict-records",r=>r.routes[0].result.rejectedFields.pop()]
		, ["npm-strict-callbacks",r=>{r.results.callables[0].component = r.results.callables[1].component;}]
		, ["npm-strict-callbacks",r=>r.results["structured-callables"][0].result.pop()]
		, ["npm-strict-callbacks",r=>{r.results.callables[0].result[0].invalidReply = false;}]
		, ["npm-direct-corpus",r=>{r.originals.records.second.report = r.originals.callables.second.report;}]
	]) {
		const r = JSON.parse(read(name)); edit(r); const raw = Buffer.from(JSON.stringify(r));
		const pin = {...ledger.npmDirectCorpus,[name]: sha256(raw)};
		assert.throws(()=>addDirectNpmSlices(slices(),{...ledger,npmDirectCorpus: pin},k=>k===name ? raw : read(k)));
	}
	assert.throws(()=>addDirectNpmSlices(slices(),ledger,k=>k==="npm-report-records" ? read("npm-report-callables") : read(k)));
});

test("no scheduled matrix or silently skipped installed case can satisfy the focused batch", () => {
	const workflow = readFileSync(".github/workflows/candidate-npm-corpus.yml","utf8");
	const guard = workflow.match(/^ {2}candidate-npm-corpus:\n {4}if: (.+)$/mu)?.[1];
	assert.ok(guard?.includes("github.event_name == 'create' &&"));
	// All three releases share a single tag guard. A reference elsewhere
	// (for example in the job name) cannot authorize an installed run.
	const ref = lane => "github.event.ref == format('ci/vo1224-" + lane + "/{0}', github.sha)";
	const successor = ref("unified-npm-corpus"), repair = ref("repaired-npm-corpus");
	const releases = ref("npm-corpus") + " || (" + successor + " || " + repair + ")";
	assert.ok(guard.includes("(github.event.ref_type == 'tag' && (" + releases + "))"));
	assert.doesNotMatch(workflow,/^ {2}(?:schedule|push|pull_request):/mu);
	const name = corpusPackages.callables[1];
	const raw = "TAP version 13\n# Subtest: "+name+"\nok 1 - "+name+"\n1..1\n# tests 1\n# suites 0\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 1.2\n";
	checkCorpusTap(raw,name);
	for(const bad of [raw+raw,raw.replace("# pass 1","# pass 0"),raw.replace("ok 1","not ok 1"),raw.replace("# skipped 0","# skipped 1")]) assert.throws(()=>checkCorpusTap(bad,name));
});

test("the five npm field fixtures select exact installed candidate tests, never older callback suites",()=>{
	const workflow = readFileSync(".github/workflows/candidate-npm-corpus.yml","utf8");
	assert.match(workflow,/github\.event\.ref_type == 'tag' && github\.event\.ref == format\('ci\/vo1224-npm-fields\/\{0\}', github\.sha\)/u);
	assert.deepEqual(Object.keys(fieldPackages).sort(),["aliases","compounds","lists","recursive","variants"]);
	for(const [fixture,[pkg,name]] of Object.entries(fieldPackages))
	{
		assert.ok(!Object.hasOwn(corpusPackages,fixture)); assert.equal(fixture,pkg);
		const original = execFileSync("git",["show",corpusCandidate+":tests/component-"+fixture+".test.mjs"],{encoding: "utf8"});
		assert.equal(original.split('test("'+name+'"').length,2);
		assert.ok(original.includes('reportDir: "'+fixture+'/npm"'));
		checkFieldOutcome(fixture,{primitives: 19,checks: 26000,rejections: 31,constructors: 3});
		assert.throws(()=>checkFieldOutcome(fixture,{primitives: 19,checks: 0,rejections: 31,constructors: 3}));
		assert.throws(()=>checkFieldOutcome(fixture,{primitives: 19,checks: 26000,rejections: 0,constructors: 2}));
	}
});
