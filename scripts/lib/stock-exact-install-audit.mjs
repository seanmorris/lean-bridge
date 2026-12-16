/** @file Verify exact stock reports without crediting control inputs or unrelated target families. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installedRecursiveComposer} from "./repaired-recursive-composer-inventory.mjs";
import {installedStockNativePhpFin} from "./stock-native-php-direct-fin-keys.mjs";
import {installedPhpNullBatch} from "./repaired-php-null-inventory.mjs";
import {installedPhpWorkerInventory} from "./repaired-php-worker-inventory.mjs";
import {installedComposerSignatures} from "./repaired-composer-signature-inventory.mjs";
import {installedPhpDialsCases} from "./php-dials-keys.mjs";
import {installedRubyDialsCases} from "./ruby-dials-keys.mjs";
import {installedStockJvmRecursiveFields} from "./stock-jvm-recursive-field-keys.mjs";
import {installedPythonJournalCases} from "./python-journal-keys.mjs";
import {installedPythonCountingCases} from "./python-counting-keys.mjs";
import {installedPythonRackCases} from "./python-rack-keys.mjs";
import {installedPythonNominalCases} from "./python-nominal-keys.mjs";
import {installedStationFields} from "./station-installed-keys.mjs";
import {repairedPythonWorkerPositions} from "./repaired-python-worker-installs.mjs";
import {installedRubyWorkerInventory} from "./repaired-ruby-worker-installs.mjs";
import {installedStockJvmDirectSubtype} from "./stock-jvm-direct-subtype-keys.mjs";
import {installedRecursiveJvmInventory} from "./repaired-jvm-recursive-inventory.mjs";
import {installedNestedWordFields} from "./stock-nested-maven-word.mjs";
import {qualifyStockNestedMaven} from "./stock-nested-maven-evidence.mjs";
import {installedManagedNullReceipt} from "./repaired-managed-null-inventory.mjs";
import {installedRepairedClrHostFields} from "./repaired-clr-host-field-keys.mjs";
import {installedRepairedJvmHostFields} from "./repaired-jvm-host-field-keys.mjs";
import {qualifyRepairedRecursiveNuget} from "./repaired-nuget-recursive-inventory.mjs";
import {managedRefinementReceiptCases} from "./repaired-managed-refinement-deliveries.mjs";
import {installedManagedUnitPositions} from "./repaired-managed-unit-inventory.mjs";
import {installedRepairedClrIterators,installedRepairedJvmIterators} from "./repaired-managed-iterator-installs.mjs";

const read=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
const history=name=>read("../candidate-226b7fe8/"+name+".json");

/**
 * Authenticate the reports reproduced under the guarded launchers. Some
 * controls are separate files even when their original hashes are embedded
 * in a repaired receipt. Compare them too, but never award control positions.
 *
 * @param input - Guarded report reader, or a retained compact comparison.
 */
export async function exactInstallAudit(input)
{
	const collect=typeof input==="function",reports={},seen=new Set();
	const match=async(file,raw)=>{
		assert.ok(!Object.hasOwn(reports,file),file);
		reports[file]=sha256(raw);
		if(collect)assert.equal(sha256(await input(file)),reports[file],file+" changed");
		return raw;
	};
	const compare=async file=>match(file,await read(file));
	const add=ids=>{
		for(const id of ids)
		{
			assert.ok(!seen.has(id),id);
			seen.add(id);
		}
	};
	add(await installedRecursiveComposer(compare,seen));
	add(await installedComposerSignatures(compare,seen));
	// This independent control was recorded as a digest in the replay guide.
	const finControl="php-direct-fin-control.json";
	reports[finControl]="c4e61028ca8509f73fd9f7206fc03dfc55c130948be2b474b0e1ee98648f617f";
	if(collect)assert.equal(sha256(await input(finControl)),reports[finControl],finControl+" changed");
	add(installedStockNativePhpFin(await history("php-direct-fin"),await compare("php-direct-fin-installs.json"),seen));
	await compare("php-native-null-control.json");
	const nullable=await installedPhpNullBatch(file=>file.startsWith("php-native-")?compare(file):read(file),seen);
	add(nullable.filter(id=>id.startsWith("php-native/")));
	add(installedPhpDialsCases(await compare("php-dials-control.json"),await compare("php-dials-installs.json"),seen));
	for(const [suite,validate] of [
		["ruby-dials",installedRubyDialsCases]
		, ["python-journal",installedPythonJournalCases]
		, ["python-counting",installedPythonCountingCases]
		, ["python-rack",installedPythonRackCases]
		, ["python-nominal",installedPythonNominalCases]
	]) {
		const control=await read(suite+"-control.json"),repair=await read(suite+"-installs.json");
		add(validate(control,repair,seen));
		for(const [stage,raw] of [["control",control],["repair",repair]])
			for(const [route,{stock}] of Object.entries(JSON.parse(raw).records))
				await match(suite+"-"+route+"-"+stage+".json",canonicalJson(stock));
	}
	add(installedStationFields(await compare("station-control.json"),await compare("station-installs.json"),seen));
	for(const host of ["php","python","ruby"])await compare(host+"-worker-install-control.json");
	add(await installedPhpWorkerInventory(await compare("php-workers.json"),seen));
	add(await installedRubyWorkerInventory(await compare("ruby-workers.json"),seen));
	const python=await compare("python-workers.json");
	assert.equal(sha256(python),"4bd61ef69f8a5b57fe8b35bd68c208e3c6c70716cab108b62b285e71b355df05");
	add(await repairedPythonWorkerPositions(JSON.parse(python)));

	for(const host of ["nuget","jvm"])await compare(host+"-recursive-install-control.json");
	const nuget=await compare("nuget-recursive-installs.json");
	assert.equal(sha256(nuget),"99e9e046626afb191bb3eb4b48f4a3fca3776db64a23464f7eda289ec1ceee64");
	add(await qualifyRepairedRecursiveNuget(JSON.parse(nuget),seen));
	add(await installedRecursiveJvmInventory(await compare("jvm-recursive-installs.json"),seen));
	const jvmControl=await history("jvm-recursive-field"),jvmRepair=await read("maven-recursive-field-installs.json");
	await match("jvm-recursive-field-control.json",jvmControl);
	await match("jvm-recursive-field-repair.json",canonicalJson(JSON.parse(jvmRepair).result));
	add(installedStockJvmRecursiveFields(jvmControl,jvmRepair,seen));
	add(await installedManagedNullReceipt(await compare("jvm-host-null.json"),"jvm",seen));
	add(installedRepairedClrHostFields(await history("clr-host-fields"),await compare("nuget-host-field-installs.json"),seen));
	add(installedRepairedJvmHostFields(await history("jvm-host-fields"),await compare("maven-host-field-installs.json"),seen));
	add(installedStockJvmDirectSubtype(await compare("maven-direct-subtype-installs.json"),seen));
	const controls=JSON.parse(await compare("nested-maven-stock-controls.json")),nested=await compare("nested-maven-stock-installs.json");
	const repaired=JSON.parse(nested);
	const fin=new Set(managedRefinementReceiptCases("fin",await history("managed-callback-fin"),await read("managed-callback-fin.json")));
	assert.equal(repaired.sites.filter(id=>fin.has(id)).length,4);
	add(await qualifyStockNestedMaven(controls,repaired,fin));
	add(await installedNestedWordFields(nested,await compare("maven-subtype-fields.json"),seen));
	add(await installedManagedUnitPositions(async file=>{
		const raw=await read(file);
		if(!file.endsWith("-unit-restore.json"))return raw;
		const group=file.includes("nuget-")?"nuget":"jvm";
		const stage=file.startsWith("../")?"successor":"repair";
		return match("unit-"+group+"-"+stage+(group==="nuget"?"-git":"")+".json",raw);
	},seen));
	for(const [host,name,manager,validate] of [
		["jvm","jvm","maven",installedRepairedJvmIterators]
		, ["clr","independent-clr","nuget",installedRepairedClrIterators]
	]) {
		const control=await history(host+"-immediate"),repair=await read(manager+"-iterator-installs.json");
		await match(name+"-dials-control.json",control);
		await match(name+"-dials-repair.json",canonicalJson(JSON.parse(repair).result));
		add(validate(control,repair,seen));
	}
	const positions=[...seen].sort(),record={reports,positions: sha256(canonicalJson(positions))};
	if(!collect)assert.deepEqual(input,record);
	return {record,positions};
}
