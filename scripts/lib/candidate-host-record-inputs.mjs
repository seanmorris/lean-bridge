/** @file Input authority for rerunning real host-object field callers. Historical runs do not count as candidate executions. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";

/**
 * Check the public record fields for a host binding.
 *
 * @param ir - Public binding IR for this author route.
 * @param target - Requested downstream target.
 */
export function hostFieldContract(ir,target)
{
	assert.ok(["dotnet","jvm"].includes(target));
	assert.equal(ir.schemaVersion,4);const pair=ir.types.find(x=>x.id==="lean:Gauge.Pair");
	assert.deepEqual(pair.fields.map(f=>f.name),["lead","sample","sequence","spare"]);
	assert.deepEqual([pair.kind,pair.representation,pair.aggregate?.ownership],["record","owned","lease"]);
	const member=ir.types.find(x=>x.id==="host:meter.Box");
	assert.deepEqual([member.kind,member.representation,member.host.targets],["resource","identity",[target]]);
	for(const f of [pair.fields[0],pair.fields[3]])assert.deepEqual([f.type.kind,f.type.id,f.mutability],["named",member.id,"immutable"]);
	const flip=ir.declarations.find(x=>x.source.declaration==="Gauge.flip");
	assert.deepEqual([flip.parameters[0].ownership,flip.result.ownership],["borrow","lease"]);
	return {type: pair.id,fields: ["lead","spare"],operation: flip.source.declaration};
}

export const recordFieldLanes={
	dotnet: {target: "nuget",dir: "dotnet-host-record",output: "dotnet-host-record",clients: {dotnet: ["Program.cs","ReferenceEquals(result.Lead,b) && ReferenceEquals(result.Spare,a)"]},review: "814186ab7b9ad53279dd681f2470a61e8c08145bf42b4cf37d8c32396de6dc21"}
	, jvm: {target: "maven",dir: "jvm-host-record",output: "jvm-host-record",clients: {java: ["Installed.java","result.getLead()==b && result.getSpare()==a"],kotlin: ["Installed.kt","result.lead === b && result.spare === a"]},review: "f1408f61dd910dc4ae23111c7a1e5f2ab3a72b36ce8d407dcd49d3d8a055c9f5"}
	, php: {target: "php-native",dir: "php-host-record",output: "php-host-record",clients: {"php-native": ["consumer.php","$out->primary_meter===$b && $out->backup_meter===$a"]},review: "e8930750d3e415047a8a217c338cd05ef4559b09aeaa730f3ddafab374e863da"}
	, python: {target: "pypi",dir: "python-host-record",output: "python-host-record-fields",clients: {python: ["consumer.py","other.primary is b and other.backup is a"]},review: "d8344e314c4a6b1d274a12c92bc6d244a2881c50cd45ecfe1eacff0dd6107d3c"}
	, ruby: {target: "rubygems",dir: "ruby-host-record",output: "ruby-host-record-fields",clients: {ruby: ["consumer.rb","survivor.active_meter.equal?(b) && survivor.spare_meter.equal?(a)"]},review: "872ec72f3e5ef42550c8addbd31c858d7a92f6fa451531a23fab191205673333"}
	, rust: {target: "cargo",dir: "rust-host-record",output: "rust-host-record",clients: {rust: ["consumer.rs","Rc::ptr_eq(flipped.lead().as_rc(),&y)"]},review: "8182c615952eede9ddd397264687f7c7e18f6346507d4addfd11ea12ff36996a"}
};
/**
 * Read the selected host's original record fixture.
 *
 * @param lane - Target-specific installation and verification settings.
 * @param read - Read a retained input by name.
 */
export function hostRecordInputs(lane,read)
{
	const s=recordFieldLanes[lane];assert.ok(s,lane);
	const test="tests/helpers/"+lane+"-host-record-installed.mjs",testSha=sha256(read(test)),clients={},history={};
	for(const [host,[name,assertion]] of Object.entries(s.clients))
	{
		const path="tests/fixtures/"+s.dir+"/"+name,b=read(path);assert.ok(b.toString().includes(assertion),host+" no longer checks field identity");clients[host]={path,sha256: sha256(b)};
	}
	for(const abi of lane==="python"?["cp311","cp312"]:["default"])
	{
		const base="docs/evidence/"+s.output+"-20261126/"+(abi==="default"?"":abi+"/");history[abi]={};
		for(const route of ["ordinary","reviewed"])
		{
			const raw=read(base+route+".package-set.json"),execBytes=read(base+route+".execution.json"),e=JSON.parse(execBytes),r=JSON.parse(raw);
			assert.deepEqual([e.route,e.packageSetSha256,e.reviewedSourceSha256],[route,sha256(raw),route==="ordinary"?null:s.review]);
			assert.ok(r.packages.some(p=>p.role==="component"&&p.target===s.target));assert.match(r.source.treeSha256,/^[a-f0-9]{64}$/u);
			for(const [h,[file]] of Object.entries(s.clients))assert.equal(lane==="jvm"?e.clients[file]:e.consumerSha256,clients[h].sha256,"Historical client differs: "+h);
			const negative=lane==="jvm"?["WrongMeter.java","WrongMeter.kt"]:lane==="dotnet"?["WrongMeter.cs"]:[];
			if(lane==="jvm")assert.deepEqual(Object.keys(e.clients).sort(),[...Object.values(s.clients).map(([file])=>file),...negative].sort());
			for(const name of negative)assert.equal(sha256(read("tests/fixtures/"+s.dir+"/"+name)),lane==="jvm"?e.clients[name]:e.wrongMeterSha256);
			history[abi][route]={execution: sha256(execBytes),receipt: e.packageSetSha256,tree: r.source.treeSha256};
		}
		assert.notEqual(history[abi].ordinary.tree,history[abi].reviewed.tree);
	}
	return {target: s.target,reviewedInput: s.review,test,testSha,clients,history};
}
