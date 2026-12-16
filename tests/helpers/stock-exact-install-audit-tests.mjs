/** @file Exact report reconciliation must not credit a control, shared field or substituted caller. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {exactInstallAudit} from "../../scripts/lib/stock-exact-install-audit.mjs";

const read=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
const raw=await read("exact-install-process-audit.json"),record=JSON.parse(raw);
test("the exact guarded installs cover six profiles without counting the four Maven Fin fields twice",async()=>{
	assert.equal(sha256(raw),"05d90feea26809a6ad1e51ef6aea93fabcf0c90443e4ffd73834874e9601d858");
	assert.equal(Object.keys(record.reports).length,63);
	const {positions}=await exactInstallAudit(record);
	const byHost=Map.groupBy(positions,id=>id.split("/")[0]);
	assert.deepEqual(Object.fromEntries([...byHost].map(([host,ids])=>[host,ids.length])),{
		dotnet: 18,java: 42,kotlin: 42,"php-native": 60,python: 26,ruby: 24
	});
	assert.equal(new Set(positions).size,212);
	assert.ok(!positions.some(id=>/^(java|kotlin)\/fin\/.+\/field$/u.test(id)));
});
test("the original control and the repaired application must match independently",async()=>{
	const missing=structuredClone(record);
	delete missing.reports["jvm-recursive-install-control.json"];
	await assert.rejects(exactInstallAudit(missing),assert.AssertionError);
	const swapped=structuredClone(record);
	swapped.reports["unit-nuget-repair-git.json"]=record.reports["unit-nuget-successor-git.json"];
	await assert.rejects(exactInstallAudit(swapped),assert.AssertionError);
	const wrong=structuredClone(record);
	wrong.reports["jvm-dials-repair.json"]=record.reports["jvm-dials-control.json"];
	await assert.rejects(exactInstallAudit(wrong),assert.AssertionError);
	for(const file of ["jvm-recursive-field-repair.json","ruby-dials-reviewed-ir-control.json","python-rack-reviewed-repair.json"])
	{
		const incomplete=structuredClone(record);
		delete incomplete.reports[file];
		await assert.rejects(exactInstallAudit(incomplete),assert.AssertionError);
	}
	await assert.rejects(exactInstallAudit(name=>read(name==="php-recursive-installs.json"
		?"php-recursive-install-control.json":name)),/php-recursive-installs.json changed/u);
});
