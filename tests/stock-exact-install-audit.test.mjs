/** @file Exact report reconciliation must not credit a control, shared field or substituted caller. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {exactInstallAudit} from "../scripts/lib/stock-exact-install-audit.mjs";

const read=name=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
const raw=await read("exact-install-process-audit.json"),record=JSON.parse(raw);
test("the exact guarded installs cover six profiles without counting the four Maven Fin fields twice",async()=>{
	assert.equal(sha256(raw),"a1d11f28f18fff1d8ad083e5a6a3bd5af7d3faf9fecfd9bc473077824722ae20");
	assert.equal(Object.keys(record.reports).length,41);
	const {positions}=await exactInstallAudit(record);
	const byHost=Map.groupBy(positions,id=>id.split("/")[0]);
	assert.deepEqual(Object.fromEntries([...byHost].map(([host,ids])=>[host,ids.length])),{
		dotnet: 18,java: 40,kotlin: 40,"php-native": 60,python: 18,ruby: 22
	});
	assert.equal(new Set(positions).size,198);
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
	await assert.rejects(exactInstallAudit(name=>read(name==="php-recursive-installs.json"
		?"php-recursive-install-control.json":name)),/php-recursive-installs.json changed/u);
});
