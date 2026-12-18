/** @file Map primitive and collection cells to historical package/test identities on the pinned PR tree. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { candidateGapRows,nominalCandidateSlices } from "./lib/candidate-release-gaps.mjs";
import { addDirectNpmSlices } from "./lib/candidate-direct-npm-cells.mjs";
import { addNpmExportCells } from "./lib/candidate-npm-export-positions.mjs";
import { addNpmFieldCells } from "./lib/candidate-npm-field-ledger.mjs";
import { addPartialJvmCells,addStructuredJvmCells } from "./lib/candidate-jvm-positions.mjs";
import { addPythonCorpusCells } from "./lib/candidate-python-cells.mjs";
import { addCFamilyCells } from "./lib/candidate-c-family-cells.mjs";
import { addPhpCorpusCells } from "./lib/candidate-php-cells.mjs";
import { addPhpWasmCells } from "./lib/candidate-php-wasm-cells.mjs";
import { addPerlCallableCells,addPerlRecordCells,addPerlStructuredCells } from "./lib/candidate-perl-callable-cells.mjs";
import { addWitCorpusCells } from "./lib/candidate-wit-cells.mjs";
import { addPayloadFieldCells } from "./lib/candidate-structured-payload-fields.mjs";
import { addJvmArrayFieldCells } from "./lib/candidate-jvm-array-field.mjs";
import { addNativeFieldCells } from "./lib/candidate-native-field-cells.mjs";
import { addJvmFieldCells } from "./lib/candidate-jvm-field-cells.mjs";
import { addInstalledFieldCells } from "./lib/candidate-installed-fields-cells.mjs";
import { addComponentFieldCells } from "./lib/candidate-component-field-cells.mjs";
import { addPhpWasmFieldCells } from "./lib/candidate-php-wasm-field-cells.mjs";
import { addRubyCells } from "./lib/candidate-ruby-cells.mjs";
import { addOracleCells } from "./lib/candidate-oracle-cells.mjs";
import { addComponentOracleCells } from "./lib/candidate-component-oracle-cells.mjs";
import { addNugetCells } from "./lib/candidate-nuget-positions.mjs";
import { addRustCells } from "./lib/candidate-rust-positions.mjs";
import {addNativeUnitCells} from "./lib/candidate-c-family-unit.mjs";
import {addPerlCollectionExports} from "./lib/candidate-perl-collection-exports.mjs";
import {addDotnetUnitCells} from "./lib/candidate-dotnet-unit.mjs";
import {addJvmUnitCells} from "./lib/candidate-jvm-unit.mjs";

const root = fileURLToPath(new URL("../",import.meta.url));
const dir = new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url);
const read = lane=>readFileSync(new URL(lane+".json",dir));
const ledger = JSON.parse(read("ledger")), slices = nominalCandidateSlices(ledger,read);
addDirectNpmSlices(slices,ledger,read);
const exact = new Map(); addNpmExportCells(exact,ledger,read);
addNpmFieldCells(exact,ledger,read);
addPartialJvmCells(exact,ledger,read);
addStructuredJvmCells(exact,ledger,read);
addOracleCells(exact,ledger,read);
addComponentOracleCells(exact,ledger,read);
addCFamilyCells(exact,ledger,read);
addRubyCells(exact,ledger,read);
addPythonCorpusCells(exact,ledger,read);
addNugetCells(exact,ledger,read);
addRustCells(exact,ledger,read);
addPayloadFieldCells(exact,ledger,read);
addJvmArrayFieldCells(exact,ledger,read);
addNativeFieldCells(exact,ledger,read);
addJvmFieldCells(exact,ledger,read);
addInstalledFieldCells(exact,ledger,read);
addComponentFieldCells(exact,ledger,read);
addPhpCorpusCells(exact,ledger,read);
addPhpWasmCells(exact,ledger,read);
addPhpWasmFieldCells(exact,ledger,read);
addPerlCallableCells(exact,ledger,read);
addPerlRecordCells(exact,ledger,read);
const perlDirectCollectionExports=addPerlCollectionExports(exact,ledger,read);
const perlStructuredCallbacks=addPerlStructuredCells(exact,ledger,read);
addWitCorpusCells(exact,ledger,read);
addNativeUnitCells(exact,ledger,read);addDotnetUnitCells(exact,ledger,read);addJvmUnitCells(exact,ledger,read);
const unitCallbackSupplements={};
const git = (...args)=>execFileSync("git",args,{cwd: root,maxBuffer: 128*1024**2});
assert.equal(git("rev-parse",ledger.candidate+":docs/type-surface.v1.json").toString().trim(),ledger.inventoryBlob);
const doc = JSON.parse(git("cat-file","blob",ledger.inventoryBlob));
const [mode="--summary",filter,...rest] = process.argv.slice(2);
assert.ok(["--summary","--rows","--sources"].includes(mode) && !rest.length);
const observations = new Map(doc.observations.map(o=>[o.id,o]));
const sources = new Map(doc.evidence.map(e=>[e.id,e]));
const counts = {}, uses = new Map(), fixtures = new Set(), matches = [], components = new Set(), shared = new Set();
for(const lane of ["npm","browser","python","native","jvm"])
{
	for(const route of JSON.parse(read("nominal-subtype-"+lane)).routes)
	{
		if(lane==="npm")
		{
			components.add(route.artifacts.nominalprimitivesubtypes.sha256);
			shared.add(route.artifacts["@lean-bridge/runtime"].sha256);
		}
		if(lane==="browser") components.add(route.archiveSha256.component);
		if(lane==="python") components.add(route.handoff.archiveSha256);
		if(lane==="native") for(const p of route.packages) components.add(p.artifact.sha256);
		if(lane==="jvm") for(const a of route.artifacts.filter(a=>a.path.endsWith(".jar"))) components.add(a.sha256);
	}
}
const batches = {npm: ["npm-callables-installed","npm-structured-callables-installed","npm-records-installed"]};
const sharedMatches = [], batch = {primitive: 0,collection: 0}, family = {};
const accepted = {primitive: 0,collection: 0};
const directExports = {primitive: 0,collection: 0};
const directFields = {primitive: 0,collection: 0};
const jvmAccepted = {primitive: 0,collection: 0};
const oracleAccepted = {primitive: 0,collection: 0};
const nugetAccepted = {primitive: 0,collection: 0};
const cargoAccepted = {primitive: 0,collection: 0};
const pythonAccepted = {primitive: 0,collection: 0};
const rubyAccepted = {primitive: 0,collection: 0};
const cFamilyAccepted = {primitive: 0,collection: 0};
const phpAccepted = {primitive: 0,collection: 0};
const phpWasmAccepted = {primitive: 0,collection: 0};
const perlAccepted = {primitive: 0,collection: 0};
const perlFields = {primitive: 0,collection: 0};
const witAccepted = {primitive: 0,collection: 0};
const payloadFieldAccepted = {primitive: 0,collection: 0};
const nativeFieldAccepted = {primitive: 0,collection: 0},jvmFieldAccepted = {primitive: 0,collection: 0};
const installedFieldAccepted = {primitive: 0,collection: 0};
const componentFieldAccepted = {primitive: 0,collection: 0};
const componentOracleAccepted = {primitive: 0,collection: 0};
if(mode==="--rows" && filter) assert.ok(doc.profiles.some(p=>p.id===filter),"Unknown profile");
if(mode==="--summary") assert.equal(filter,undefined);
for(const row of candidateGapRows(doc,slices,exact))
{
	if(row.requirement==="reviewed-exclusion" || !["primitive","collection"].includes(row.family)) continue;
	assert.equal(row.installedState,"passed");
	const obs = observations.get(row.observation);
	assert.equal(obs.stages.packaging.state,"passed");
	const references = row.historicalEvidence.filter(id=>obs.stages.packaging.evidence.includes(id));
	assert.ok(references.length>0,row.id);
	for(const id of references)
	{
		assert.ok(sources.has(id));
		uses.set(id,(uses.get(id)??0)+1);
	}
	const npm = ["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"].includes(row.profile);
	const first = npm && references.some(id=>batches.npm.includes(id));
	if(first) batch[row.family]++;
	if(first && row.candidateSlices.length) accepted[row.family]++;
	if(exact.has(row.id))
	{
		const evidence=exact.get(row.id).evidence;
		const group=["php-collections","wit-collections","php-wasm-collections"].includes(evidence) ? componentFieldAccepted : ["dotnet-collections","rust-collections","python-collections","ruby-collections"].includes(evidence) ? installedFieldAccepted
			: evidence==="perl-collections" ? perlFields : evidence==="perl-callables" ? perlAccepted : evidence.startsWith("php-wasm-") ? phpWasmAccepted : evidence.startsWith("native-wit-") ? witAccepted : evidence.startsWith("native-php-") ? phpAccepted : npm ? row.position==="field" ? directFields : directExports
				: evidence==="jvm-collections" ? jvmFieldAccepted : evidence==="native-collections" ? nativeFieldAccepted : ["structured-payload-fields","jvm-array-field"].includes(evidence) ? payloadFieldAccepted : evidence==="native-oracle-corpus" ? oracleAccepted : evidence.startsWith("component-oracle-") ? componentOracleAccepted : evidence.startsWith("c-family-") ? cFamilyAccepted : row.profile==="dotnet" ? nugetAccepted
					: row.profile==="rust" ? cargoAccepted : row.profile==="ruby" ? rubyAccepted : row.profile==="python" ? pythonAccepted : ["java","kotlin"].includes(row.profile) ? jvmAccepted : null;
		if(["jvm","dotnet","c","cpp"].some(p=>evidence===p+"-unit-callback"))
		{
			assert.equal(row.family,"primitive");unitCallbackSupplements[row.profile]=(unitCallbackSupplements[row.profile]??0)+1;
		}
		else if(["perl-collection-exports","perl-structured-callables"].includes(evidence)) assert.equal(row.family,"collection");
		else
		{assert.ok(group,evidence); group[row.family]++;}
	}
	family[row.family] = (family[row.family]??0)+1;
	counts[row.profile] = (counts[row.profile]??0)+1;
	if(mode==="--rows" && (!filter || filter===row.profile))
		console.log(JSON.stringify({cell: row.id,observation: row.observation,references,firstNpmBatch: first,candidateSlices: row.candidateSlices}));
}
let artifacts = 0;
for(const [id,cells] of [...uses].sort(([a],[b])=>a.localeCompare(b)))
{
	const e = sources.get(id);
	const tests = [...new Set(e.command.match(/tests\/[\w./-]+\.mjs/gu)??[])];
	assert.ok(e.command && e.artifacts.length,id);
	for(const item of e.artifacts)
	{
		assert.match(item.sha256,/^[a-f0-9]{64}$/u); artifacts++;
		if(components.has(item.sha256)) matches.push({id,...item});
		if(shared.has(item.sha256)) sharedMatches.push({id,...item});
	}
	for(const t of tests) fixtures.add(t);
	if(mode==="--sources" && (!filter || filter===id))
		console.log(JSON.stringify({id,cells,revision: e.revision,command: e.command,tests,artifacts: e.artifacts,scope: e.scope}));
}
if(mode==="--sources" && filter) assert.ok(uses.has(filter),"Unknown evidence ID");
if(mode==="--summary") console.log(JSON.stringify({
	candidate: ledger.candidate
	, inventoryBlob: ledger.inventoryBlob
	, family
	, profiles: counts
	, historicalSources: uses.size
	, artifactEntries: artifacts
	, testFilesInCommands: fixtures.size
	, distinctCandidateComponents: components.size
	, componentMatches: matches
	, sharedRuntimeMatches: sharedMatches
	, artifactComparisonScope: "nominal-subtype-only"
	, firstNpmBatch: {references: batches.npm,potentialCells: batch,acceptedCells: accepted}
	, supplementalNpmExports: directExports
	, supplementalNpmFields: directFields
	, completedJvmSuites: jvmAccepted
	, nativeOracle: oracleAccepted
	, cFamilyCorpus: cFamilyAccepted
	, unitCallbackSupplements
	, phpCorpus: phpAccepted
	, phpWasmCorpus: phpWasmAccepted
	, perlPrimitiveCorpus: perlAccepted
	, perlRecordFields: perlFields
	, perlDirectCollectionExports
	, perlStructuredCallbacks
	, witCorpus: witAccepted
	, structuredPayloadFields: payloadFieldAccepted
	, nativeRecordFields: nativeFieldAccepted
	, jvmRecordFields: jvmFieldAccepted
	, downstreamRecordFields: installedFieldAccepted
	, componentRecordFields: componentFieldAccepted
	, componentOracle: componentOracleAccepted
	, nugetCorpus: nugetAccepted
	, cargoCorpus: cargoAccepted
	, rubyCorpus: rubyAccepted
	, pythonCorpus: pythonAccepted
},null,2));
