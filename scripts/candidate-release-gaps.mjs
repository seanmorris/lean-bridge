/** @file Print the complete candidate release gap list (JSON lines), or an eight-family summary. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { candidateGapRows, checkedCandidateSlices, nominalCandidateSlices } from "./lib/candidate-release-gaps.mjs";
import {addNativeSignatureCells} from "./lib/candidate-native-signature-cells.mjs";
import {addWorkshopObjectCells} from "./lib/candidate-workshop-cells.mjs";
import {addWorkshopDeliveryCells} from "./lib/candidate-workshop-delivery-cells.mjs";
import {addLanguageFinCells} from "./lib/candidate-language-fin-cells.mjs";
import {addOptionFinCells} from "./lib/candidate-option-fin-cells.mjs";
import { priorQualifications } from "./lib/candidate-prior-qualifications.mjs";
import { nativePulseCells } from "./lib/candidate-native-pulse-cells.mjs";
import { addDirectNpmSlices } from "./lib/candidate-direct-npm-cells.mjs";
import { addNpmExportCells } from "./lib/candidate-npm-export-positions.mjs";
import { addNpmFieldCells } from "./lib/candidate-npm-field-ledger.mjs";
import { addPartialJvmCells,addStructuredJvmCells } from "./lib/candidate-jvm-positions.mjs";
import { addPythonCorpusCells } from "./lib/candidate-python-cells.mjs";
import { addCFamilyCells } from "./lib/candidate-c-family-cells.mjs";
import { addPhpCorpusCells } from "./lib/candidate-php-cells.mjs";
import { addPhpWasmCells } from "./lib/candidate-php-wasm-cells.mjs";
import { addWitCorpusCells } from "./lib/candidate-wit-cells.mjs";
import { addPayloadFieldCells } from "./lib/candidate-structured-payload-fields.mjs";
import { addJvmArrayFieldCells } from "./lib/candidate-jvm-array-field.mjs";
import { addNativeFieldCells } from "./lib/candidate-native-field-cells.mjs";
import { addJvmFieldCells } from "./lib/candidate-jvm-field-cells.mjs";
import { addInstalledFieldCells } from "./lib/candidate-installed-fields-cells.mjs";
import { addComponentFieldCells } from "./lib/candidate-component-field-cells.mjs";
import { addPhpWasmFieldCells } from "./lib/candidate-php-wasm-field-cells.mjs";
import { addNativeIoCells } from "./lib/candidate-native-io-cells.mjs";
import { addNestedBrowserCells } from "./lib/candidate-nested-browser-cells.mjs";
import { addNestedFinFields } from "./lib/candidate-nested-fin-field.mjs";
import { addRubyCells } from "./lib/candidate-ruby-cells.mjs";
import { addOracleCells } from "./lib/candidate-oracle-cells.mjs";
import { addComponentOracleCells } from "./lib/candidate-component-oracle-cells.mjs";
import { addCallableIdentityCells } from "./lib/candidate-callable-identity.mjs";
import { addPythonIdentityCells } from "./lib/candidate-python-identity.mjs";
import { addDirectProofCells } from "./lib/candidate-proof-cells.mjs";
import {candidateProofRefusals,proofAuditPath} from "./lib/candidate-proof-refusals.mjs";
import { addPerlProofCells } from "./lib/candidate-perl-proof-cells.mjs";
import { addPerlCallableCells,addPerlRecordCells,addPerlStructuredCells } from "./lib/candidate-perl-callable-cells.mjs";
import { addPerlIdentityCells } from "./lib/candidate-perl-identity.mjs";
import { addNpmContractCells } from "./lib/candidate-npm-contract-cells.mjs";
import { addNpmCheckedCells } from "./lib/candidate-npm-checked-cells.mjs";
import {addCallbackProofCells} from "./lib/candidate-npm-callback-proof.mjs";
import {addFiveIdentityCells} from "./lib/candidate-five-identity-cells.mjs";
import {addJvmUnitCells} from "./lib/candidate-jvm-unit.mjs";
import {addDotnetUnitCells} from "./lib/candidate-dotnet-unit.mjs";
import {addNativeUnitCells} from "./lib/candidate-c-family-unit.mjs";
import {addDependentSignatureCells} from "./lib/candidate-dependent-cells.mjs";
import {addNpmBoundsEffects} from "./lib/candidate-npm-bounds-effects-cells.mjs";
import {addPerlCollectionExports} from "./lib/candidate-perl-collection-exports.mjs";
import { addNugetCells } from "./lib/candidate-nuget-positions.mjs";
import { addRustCells } from "./lib/candidate-rust-positions.mjs";

const args = process.argv.slice(2);
const key = args[0]==="--candidate" ? args.splice(0,2)[1] : "226b7fe8";
assert.ok(["95fcc027","226b7fe8"].includes(key),"Expected a known candidate: 95fcc027 or 226b7fe8");
const [mode = "--summary",filter,...extra] = args;
assert.ok(["--summary","--rows","--gaps"].includes(mode) && !extra.length,"Usage: candidate-release-gaps [--candidate <short SHA>] [--summary|--rows|--gaps] [profile]");
const dir = new URL("../docs/evidence/candidate-"+key+"/",import.meta.url);
const ledger = JSON.parse(readFileSync(new URL("ledger.json",dir)));
assert.equal(ledger.candidate.slice(0,8),key);
const verify = key==="95fcc027" ? checkedCandidateSlices : nominalCandidateSlices;
const read = lane=>readFileSync(new URL(lane+".json",dir));
const slices = verify(ledger,read), exact = key==="226b7fe8" ? nativePulseCells(ledger,read) : new Map();
if(key==="226b7fe8")
{
	addDirectNpmSlices(slices,ledger,read); addNpmExportCells(exact,ledger,read);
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
	addCallableIdentityCells(exact,ledger,read);
	addPythonIdentityCells(exact,ledger,read);
	addDirectProofCells(exact,ledger,read);
	addPerlProofCells(exact,ledger,read);
	addPerlCallableCells(exact,ledger,read);
	addPerlRecordCells(exact,ledger,read);
	addPerlCollectionExports(exact,ledger,read);
	addPerlStructuredCells(exact,ledger,read);
	addPerlIdentityCells(exact,ledger,read);
	addNpmContractCells(exact,ledger,read);
	addNpmCheckedCells(exact,ledger,read);
	addCallbackProofCells(exact,ledger,read);
	for(const suite of ["npm-tariff","npm-ticket","npm-application-callbacks"]) addFiveIdentityCells(exact,ledger,read,suite);
	addDependentSignatureCells(exact,ledger,read);
	addDependentSignatureCells(exact,ledger,read,true);
	for(const suite of ["npm-fin-callbacks","npm-ledger"]) addNpmBoundsEffects(exact,ledger,read,suite);
	addNativeSignatureCells(exact,ledger,read);
	addWorkshopObjectCells(exact,ledger,read);
	addWorkshopDeliveryCells(exact,ledger,read);
	addLanguageFinCells(exact,ledger,read);
	addOptionFinCells(exact,ledger,read);
	addJvmUnitCells(exact,ledger,read);
	addDotnetUnitCells(exact,ledger,read);
	addNativeUnitCells(exact,ledger,read);
	addNestedBrowserCells(exact,ledger,read);
	addNestedFinFields(exact,ledger,read);
	addPayloadFieldCells(exact,ledger,read);
	addJvmArrayFieldCells(exact,ledger,read);
	addNativeFieldCells(exact,ledger,read);
	addJvmFieldCells(exact,ledger,read);
	addInstalledFieldCells(exact,ledger,read);
	addNativeIoCells(exact,ledger,read);
	addPhpCorpusCells(exact,ledger,read);
	addPhpWasmCells(exact,ledger,read);
	addPhpWasmFieldCells(exact,ledger,read);
	addWitCorpusCells(exact,ledger,read);
	addComponentFieldCells(exact,ledger,read);
}
const git = (...args) => execFileSync("git",args,{cwd: fileURLToPath(new URL("../",import.meta.url)),maxBuffer: 128*1024**2});
assert.equal(git("rev-parse",ledger.candidate+":docs/type-surface.v1.json").toString().trim(),ledger.inventoryBlob);
const doc = JSON.parse(git("cat-file","blob",ledger.inventoryBlob));
const refusals=key==="226b7fe8" ? candidateProofRefusals(ledger.candidate,git("show",ledger.candidate+":"+proofAuditPath),read("proof-refusal-control"),readFileSync(new URL("proof-refusal-control.tap",dir))) : new Map();
const prior = key==="226b7fe8" ? priorQualifications(doc,path=>git("rev-parse",ledger.candidate+":"+path).toString().trim()) : new Map();
assert.ok(!filter || doc.profiles.some(p=>p.id===filter),"Unknown profile: "+filter);
const families = {};
for(const row of candidateGapRows(doc,slices,exact))
{
	const refusal=refusals.get(row.id);
	if(refusal)
	{
		assert.deepEqual([row.family,row.position,row.requirement,row.candidateSlices.length],["proof","result","required-erasure",0]);
		row.compilerRefusal=refusal;refusals.delete(row.id);
	}
	if(filter && row.profile!==filter) continue;
	const f = families[row.family] ??= {required: 0,excluded: 0,historicalInstalledPassed: 0,additionalPreviouslyQualified: 0,withoutHistoricalWitness: 0,withCandidateSlice: 0,withoutCandidateReceipt: 0};
	if(row.requirement==="reviewed-exclusion") f.excluded++;
	else
	{
		f.required++;
		if(row.installedState==="passed") f.historicalInstalledPassed++;
		else if(prior.has(row.family)) f.additionalPreviouslyQualified++;
		else f.withoutHistoricalWitness++;
		if(prior.has(row.family)) row.priorQualification = prior.get(row.family);
		if(row.candidateSlices.length) f.withCandidateSlice++; else f.withoutCandidateReceipt++;
		if(refusal) f.expectedCompilerRefusals=(f.expectedCompilerRefusals??0)+1;
	}
	if(mode==="--rows" || (mode==="--gaps" && !row.candidateSlices.length && row.requirement!=="reviewed-exclusion")) console.log(JSON.stringify(row));
}
assert.equal(refusals.size,0,"Compiler refusal names a position outside the pinned inventory");
if(mode==="--summary") console.log(JSON.stringify({candidate: ledger.candidate,inventoryBlob: ledger.inventoryBlob,priorQualifications: Object.fromEntries(prior),families},null,2));
