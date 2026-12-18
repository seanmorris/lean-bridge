/** @file Public field contract for the frozen Rack consumer. A direct Box call is not a Rack field. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostRecordInputs} from "./candidate-host-record-inputs.mjs";

export const pythonHostFieldEntry="tests/helpers/python-host-record-installed.mjs";
export const pythonHostFieldTitle="installed Python application records preserve their original host objects";
export const pythonHostFieldOutput="installed Python record: identity, aliasing, input validation, exception identity, disposal";
/**
 * Verify the Python host field binding sites.
 *
 * @param ir - Public binding IR for this author route.
 */
export function checkPythonHostFieldSites(ir)
{
	const only=(xs,id)=>{const hits=xs.filter(x=>x.id===id);assert.equal(hits.length,1,id);return hits[0];};
	assert.equal(ir.schemaVersion,4);const record=only(ir.types,"lean:Workshop.Rack"),box=only(ir.types,"host:meter.Box");
	assert.deepEqual([record.kind,record.representation,box.kind,box.representation,box.host.targets],["record","owned","resource","identity",["python"]]);
	const named=id=>({kind: "named",id}),host=named(box.id),rack=named(record.id);
	assert.deepEqual(record.fields.map(f=>[f.name,f.type]),[["primary",host],["offset",{kind: "primitive",name: "uint32"}],["backup",host]]);
	const decl=n=>only(ir.declarations,"lean:Workshop."+n),reorder=decl("reorder");
	assert.deepEqual([reorder.parameters.map(p=>p.type),reorder.parameters[0].ownership,reorder.result.type,reorder.result.ownership],[[rack],"borrow",rack,"lease"]);
	assert.deepEqual([decl("shared").parameters.map(p=>p.type),decl("shared").result.type,decl("selectPrimary").result.type],[[host],rack,host]);
	return {record: record.id,fields: ["primary","backup"],type: box.id,operation: reorder.id};
}
/**
 * Collect the original Python host field source inputs.
 *
 * @param get - Read a pinned source file by path.
 */
export function pythonHostFieldInputs(get)
{
	const original=hostRecordInputs("python",get),controls={};
	for(const f of [
		pythonHostFieldEntry
		, "tests/helpers/package-set.mjs"
		, "tests/helpers/native-effect-consumers.mjs"
		, "tests/helpers/lake-workspace.mjs"
		, "scripts/lean-bridge.mjs"
		, ...["Workshop.lean","consumer.py"].map(n=>"tests/fixtures/python-host-record/"+n)
		, ...["lean-bridge.exports.json","lean-bridge.hosts.json","LICENSE","Workshop/Internal.lean","Workshop.lean","lean-toolchain","lakefile.toml"].map(n=>"tests/fixtures/python-host-meter/"+n)])
		controls[f]=sha256(get(f));
	assert.equal(controls[pythonHostFieldEntry],original.testSha);
	return {original,controls};
}
export const pythonHostWheels={profile: "native-python-host-v1",name: "lean-meter",version: "2.0.1",checkSites: checkPythonHostFieldSites};
/**
 * Reconstruct the tree from the candidate's Git blobs, not the producer's recorded source hash.
 *
 * @param get - Read a pinned source file by path.
 * @param inspect - Inspect the recorded producer output.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param review - Reviewed binding input.
 */
export async function pythonHostFieldAuthor(get,inspect,route,review)
{
	assert.ok(["ordinary","reviewed"].includes(route));assert.equal(review!==null,route==="reviewed");
	const root=await mkdtemp(join(tmpdir(),"lb-rack-author-")),path="tests/fixtures/python-host-meter/";
	try
	{
		const cfg=JSON.parse(get(path+"lean-bridge.exports.json"));
		if(route==="ordinary")cfg.exports=["Workshop.shared","Workshop.reorder","Workshop.selectPrimary","Workshop.weigh"];
		else
		{delete cfg.exports;await writeFile(join(root,"public.binding-ir.json"),review,{flag: "wx"});}
		for(const f of ["lean-bridge.hosts.json","LICENSE","Workshop/Internal.lean","lean-toolchain","lakefile.toml","lean-bridge.exports.json","Workshop.lean"])
		{
			const bytes=f==="lean-bridge.exports.json"?canonicalJson(cfg):get(f==="Workshop.lean"?"tests/fixtures/python-host-record/Workshop.lean":path+f);
			await mkdir(dirname(join(root,f)),{recursive: true});await writeFile(join(root,f),bytes,{flag: "wx"});
		}
		return (await inspect(root)).sourceTreeSha256;
	}finally
	{await rm(root,{recursive: true});}
}
/**
 * Validate one Python field trial and its installed wheel.
 *
 * @param options - Installed wheel and trial evidence.
 * @param options.fact - Expected build facts for the selected profile.
 * @param options.installed - Observed deployment of the published package.
 * @param options.report - Recorded results for this route.
 * @param inputs - Pinned source files and tool inputs.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param floor - Minimum supported Python version under test.
 * @param version - Selected package or interpreter version.
 */
export function checkPythonHostFieldTrial({fact,installed,report},inputs,route,floor,version)
{
	const client=inputs.original.clients.python,history=inputs.original.history["cp"+floor][route];
	assert.equal(fact.tree,history.tree);assert.deepEqual(report,{
		route,pythonVersion: version,consumerSha256: client.sha256
		, observed: pythonHostFieldOutput
		, packageSetSha256: fact.receipt
		, reviewedSourceSha256: route==="reviewed"?inputs.original.reviewedInput:null});
	if(route==="reviewed")assert.equal(fact.review,inputs.original.reviewedInput);
	assert.equal(installed.version,version);assert.deepEqual(installed.cold,{"consumer.py": pythonHostFieldOutput+"\n"});assert.deepEqual(installed.relocated,installed.cold);
	assert.deepEqual(installed.resolved,Object.fromEntries(["component","runtime"].map(role=>{const p=fact.packs[role];return [role,{name: p.name,version: p.version,wheel: p.artifact.sha256,requested: role==="component"}];})));
	return sha256(canonicalJson(installed));
}
