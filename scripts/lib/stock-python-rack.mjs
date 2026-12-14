/** @file Reopen Python's host-bound Rack records, preserving both imported Box identity fields and compiler-owned record layout. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {checkPythonHostFieldSites} from "./candidate-python-host-fields.mjs";
import {openStockPythonHostWheel} from "./stock-python-host-wheel.mjs";
import {pythonJournalInstalledFiles,pythonJournalStockTools} from "./stock-python-journal.mjs";
import {pythonRackChecks,pythonRackOutputs} from "./python-rack-observations.mjs";
export const pythonRackContract={distribution: "lean-meter",version: "2.0.1",module: "Workshop",profile: "native-python-host-v1",hostImports: true,sourceIdentity: [{module: "Workshop",sha256: "a8d6f59d5aa6c67c4f312ba0c21381f298d89d73e4475692c19cc88d22325ff0"}],sourceLicense: true,checkSites: checkPythonHostFieldSites};
/**
 * Regenerate the complete host-bound Python facade and component identity from actual compiled signatures and imported members.
 *
 * @param handoff - Exact ABI-specific component/runtime handoff.
 * @param data - Independent source configuration, imports, public model and compiler outputs.
 * @param abi - Required CPython ABI.
 * @param route - Ordinary or separately reviewed author.
 */
export function openStockPythonRack(handoff,data,abi,route)
{
	return openStockPythonHostWheel(handoff,data,abi,route,pythonRackContract);
}
/**
 * Bind exact automatic runtime resolution and closed installed files to the unchanged caller and all field/lifetime boundaries.
 *
 * @param stock - Actual isolated stock Python results.
 * @param opened - Independently reopened component/runtime wheel contents by ABI.
 * @param sources - Immutable original and verifier caller digests.
 * @param route - Ordinary or independently reviewed author.
 */
export function checkStockPythonRack(stock,opened,sources,route)
{
	assert.ok(["ordinary","reviewed"].includes(route));assert.deepEqual(Object.keys(opened).sort(),["311","312"]);const callers={consumer: sources["tests/fixtures/python-host-record/consumer.py"],boundary: sources["verifier:boundary.py"],observe: sources["verifier:observe.py"]};assert.equal(callers.consumer,"a59e82723004d26cd7c159abd90306fc2d1d2c0dbf394e0c13e1fefc41737eb8");for(const h of Object.values(callers))assert.match(h,/^[a-f0-9]{64}$/u);const archives=new Map(),floors=[];
	for(const abi of ["311","312"])
	{
		const o=opened[abi],tools=pythonJournalStockTools[abi],selected=["component","runtime"].map(role=>{
			const p=o.facts.fact.packs[role],a={name: p.name,version: p.version,file: basename(p.artifact.path),sha256: p.artifact.sha256,requested: role==="component"};if(archives.has(a.file))assert.deepEqual(archives.get(a.file),a);else archives.set(a.file,a);return a;
		}),libraries=Object.fromEntries(Object.entries(o.facts.libraries).map(([n,v])=>[n,v.sha256])),programs=Object.fromEntries(["consumer","boundary"].map(id=>[id,{caller: callers[id],stdout: pythonRackOutputs[id],observed: {libraries,pythonLibrary: tools.pythonLibrary,api: "lean_meter/__init__.py",runtime: "lean_bridge_host_runtime/__init__.py",checks: pythonRackChecks[id]}}]));floors.push({abi,version: abi==="311"?"Python 3.11.18":"Python 3.12.16",...tools,pip: "26.3.1",requested: ["lean-meter==2.0.1"],selected,files: pythonJournalInstalledFiles(o,"lean_meter"),sourceRemoved: true,observations: {installed: programs,relocated: programs}});
	}assert.equal(archives.size,3);assert.deepEqual(stock,{image: "sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",route,callers,archives: [...archives.values()].sort((a,b)=>a.file.localeCompare(b.file,"en")),floors});
}
