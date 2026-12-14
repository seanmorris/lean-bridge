/** @file Counting retains its own immediate pull contract and source identity on both CPython floors. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {checkImmediatePythonSites} from "./candidate-python-immediate.mjs";
import {openStockPythonHostWheel} from "./stock-python-host-wheel.mjs";
import {pythonJournalInstalledFiles,pythonJournalStockTools} from "./stock-python-journal.mjs";
import {pythonCountingCounts,pythonCountingOutputs} from "./python-counting-observations.mjs";
export const pythonCountingContract={distribution: "lean-counting",module: "Counting",sourceIdentity: [{module: "Counting",sha256: "73520a9340c6ed7e0e2b052616b6044068ddedd91461af71c9e04ec06817e2b5"}],sourceLicense: true,checkSites: checkImmediatePythonSites};
/**
 * Reopen every wheel byte and independently regenerate the public cursor API.
 *
 * @param handoff - Exact component/runtime wheel handoff.
 * @param data - Original or actual repaired compiler output files.
 * @param abi - Required CPython ABI.
 * @param route - Ordinary or separately reviewed author.
 */
export function openStockPythonCounting(handoff,data,abi,route)
{
	return openStockPythonHostWheel(handoff,data,abi,route,pythonCountingContract);
}
/**
 * Join the exact automatic pip resolution and closed payload to all original/boundary calls at both placements and ABIs.
 *
 * @param stock - Actual isolated stock interpreter results.
 * @param opened - Independently reopened wheel contents by ABI.
 * @param sources - Immutable original and verifier caller digests.
 * @param route - Ordinary or independently reviewed author.
 */
export function checkStockPythonCounting(stock,opened,sources,route)
{
	assert.ok(["ordinary","reviewed"].includes(route));assert.deepEqual(Object.keys(opened).sort(),["311","312"]);const callers={client: sources["tests/fixtures/python-sync-iterator/client.py"],fork: sources["tests/fixtures/python-sync-iterator/fork.py"],boundary: sources["verifier:boundary.py"],observe: sources["verifier:observe.py"]};assert.equal(callers.client,"9a1d4cd6e13596a017c5480a1aed4e07c9a98f44bd27e341aa8f2243fe9540d3");assert.equal(callers.fork,"85055623ceba640141da180f2eabfbd2b69ed9f0df0a6ebaa874a5ec69ae2dc4");for(const h of Object.values(callers))assert.match(h,/^[a-f0-9]{64}$/u);const archives=new Map(),floors=[];
	for(const abi of ["311","312"])
	{
		const o=opened[abi],tools=pythonJournalStockTools[abi],selected=["component","runtime"].map(role=>{
			const p=o.facts.fact.packs[role],a={name: p.name,version: p.version,file: basename(p.artifact.path),sha256: p.artifact.sha256,requested: role==="component"};if(archives.has(a.file))assert.deepEqual(archives.get(a.file),a);else archives.set(a.file,a);return a;
		}),libraries=Object.fromEntries(Object.entries(o.facts.libraries).map(([n,v])=>[n,v.sha256])),programs=Object.fromEntries(["client","fork","boundary"].map(id=>[id,{caller: callers[id],stdout: pythonCountingOutputs[id],marker: id==="boundary"?null:"closed",observed: {libraries,pythonLibrary: tools.pythonLibrary,api: "lean_counting/__init__.py",runtime: "lean_bridge_host_runtime/__init__.py",counts: pythonCountingCounts[id]}}]));floors.push({abi,version: abi==="311"?"Python 3.11.18":"Python 3.12.16",...tools,pip: "26.3.1",requested: ["lean-counting==1.0.0"],selected,files: pythonJournalInstalledFiles(o,"lean_counting"),sourceRemoved: true,observations: {installed: programs,relocated: programs}});
	}assert.equal(archives.size,3);assert.deepEqual(stock,{image: "sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",route,callers,archives: [...archives.values()].sort((a,b)=>a.file.localeCompare(b.file,"en")),floors});
}
