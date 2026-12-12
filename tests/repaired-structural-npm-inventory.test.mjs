/** @file A checked field, a return-only API or a compiler-only TypeScript report cannot qualify the direct argument. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkStructuralClients} from "../scripts/lib/repaired-structural-npm-inventory.mjs";
import {dependentBrowsers,engines} from "../scripts/lib/candidate-dependent-contract.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
// Use a real, relocated five-host installation as a negative control, not as evidence for this package.
const old=JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/npm-nested-records.json",import.meta.url))).checked.rows[0];
test("a working nested package does not satisfy structural scalar argument coverage",()=>{
	const row=structuredClone(old);assert.throws(()=>checkStructuralClients(row));
	row.facts.positions=["parameter"];row.original={lane: "node-browser",route:row.route,producerCommit:workshopPackageProduct,engines,profiles:dependentBrowsers,nodeExecutions:2,browserExecutions:12,lifecycleObservations:51,checks:3028,rejections:1020,dispatchObserved:false};
	for(const k of ["tap","report","browser"])row[k]=sha256(k);
	assert.throws(()=>checkStructuralClients(row));
	row.clients.original="b3cb460391e0b65f23a6b59b73beacd9643e33821345ffd730d82d7050c9c632";
	row.clients.source=sha256('import { checkStructuralSubtypes as check } from "./original.mjs";\nexport const executeCorpus = (_request,api) => check(api);\n');
	const node=row.clients.profiles["node-javascript"],ts=row.clients.profiles["node-typescript"];
	node.observation={checks:3028,rejections:1020};ts.sourceSha256="36a97b25793bbbc8e7c8880a7bc092aee7adec4fcc51992a30ccc9ca3eceb2f8";
	delete ts.result;assert.throws(()=>checkStructuralClients(row),error=>error.actual===undefined&&error.expected.rejected===true);
	ts.result={valid:String(1n<<100n),rejected:true,recovered:"1"};
	assert.throws(()=>checkStructuralClients(row),error=>error.actual.nestedcheckedrecords==="1.0.0"&&error.expected.structuralsubtypes==="1.0.0");
});
