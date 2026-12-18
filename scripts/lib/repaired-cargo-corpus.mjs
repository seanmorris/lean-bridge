/** @file Exercise the original Rust applications and rejected programs with only a named registry dependency. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {captureCorpusCompiler} from "../../tests/helpers/type-corpus-compiler.mjs";
import {rustFixtures} from "./candidate-rust-corpus.mjs";
import {namedCheckedCargo} from "./successor-portable-checked-cargo.mjs";

const stem={callables: "callable",compounds: "compound","structured-callables": "structured-callable"};
const probes={
	callables: "fn main() { assert_eq!(callables_api::call_uint32(u32::MAX, Ok).unwrap(), u32::MAX); }\n"
	, compounds: "fn main() { assert_eq!(compounds_api::result_uint32(&Err(u32::MAX)).unwrap(), Ok(u32::MAX)); }\n"
};
/**
 * Compare independently resolved crate checksums, actual successful executions, and compiler diagnostics.
 * Caller binary hashes may differ between compilers' scratch paths, not within a relocation.
 *
 * @param suite - Exact crate and original client.
 * @param row - Unchanged output of both original builds.
 * @param hosted - Named install recorded by the producer.
 * @param local - Independent named install of the same immutable bytes.
 */
export function compareCargoInstalls(suite,row,hosted,local)
{
	const name=rustFixtures[suite][1],marker=(suite==="structured-callables"?"structured":stem[suite])+"-rust-ok:"+row.facts.checks+"\n";
	const stable=v=>{
		const {executables,...facts}=v;
		assert.deepEqual(Object.keys(executables).sort(),["bounds","consumer"]);assert.notEqual(executables.bounds,executables.consumer);
		for(const h of [...Object.values(executables),v.manifest,v.lock,...Object.values(v.resolution.selected)])assert.match(h,/^[a-f0-9]{64}$/u);
		assert.deepEqual([v.archive,v.inner,v.source,v.bounds,v.registry],[row.archive.sha256,row.inner,row.facts.caller,suite==="structured-callables"?row.facts.documentedSourceSha256:sha256(probes[suite]),row.vendor]);
		assert.equal(v.resolution.source,"registry+https://github.com/rust-lang/crates.io-index");
		assert.deepEqual(v.resolution.requested,[name+"=1.0.0"]);assert.equal(v.resolution.selected[name+"-1.0.0"],v.archive);
		for(const pkg of ["num-bigint-0.4.6","sha2-0.10.9"])assert.ok(Object.hasOwn(v.resolution.selected,pkg));
		assert.deepEqual(v.rejected,row.facts.rejected);assert.equal(v.sourceRemoved,true);
		assert.deepEqual(v.observations,[false,true].map(relocated=>({relocated,outputs: [marker,""]})));
		return facts;
	};
	assert.deepEqual(stable(hosted),stable(local));
}
/**
 * Read public and documented examples from the selected product, independently of the build directory.
 *
 * @param suite - One of the three Rust package suites.
 * @param file - Immutable product blob reader returning UTF-8 text.
 */
export const cargoCorpusInputs=(suite,file)=>{
	assert.ok(Object.hasOwn(rustFixtures,suite));
	const source=file("tests/fixtures/"+stem[suite]+"-consumers/rust.rs"),guide=file("docs/consume/rust.md").split("### Structured callback values\n");
	assert.equal(guide.length,2);const examples=[...guide[1].split("\n### ")[0].matchAll(/^```rust\n([^]*?)^```$/gmu)];assert.equal(examples.length,1);
	return {source,example: examples[0][1],file};
};
/**
 * Read only literal entries in the original negative-fixture table. Require the regenerated
 * Rust file to match the bytes and expected diagnostic in the original compiler report.
 *
 * @param suite - Installed Rust corpus suite.
 * @param helper - Exact source of its original compiler checks.
 * @param rejected - Original reported program hashes and diagnostics, when available.
 */
export function cargoNegativeSources(suite,helper,rejected)
{
	assert.ok(Object.hasOwn(rustFixtures,suite));const [,name,count]=rustFixtures[suite];
	const parts=helper.split("const negatives = [\n");assert.equal(parts.length,2);
	const end=parts[1].split("\n\t];\n\tconst rejected = [];");assert.equal(end.length,2);
	const neg=end[0].split("\n").map((line,i)=>{
		const entry=line.trim().match(/^(, )?\["([a-z][a-z0-9-]*)", (?:"([^"\\]*)"|'([^'\\]*)'), "([A-Za-z0-9_]+)"\]$/u);assert.ok(entry,line);
		assert.equal(Boolean(entry[1]),i>0);const source="use "+name.replaceAll("-","_")+" as api; fn main() { "+(entry[3]??entry[4])+" }\n";
		return {name: entry[2],code: entry[5],source,sourceSha256: sha256(source)};
	});
	assert.equal(neg.length,count);assert.equal(new Set(neg.map(n=>n.name)).size,count);
	if(rejected)assert.deepEqual(neg.map(({name,code,sourceSha256})=>({name,code,sourceSha256})),rejected.map(({diagnostics,...rest})=>{assert.ok(Number.isSafeInteger(diagnostics)&&diagnostics>0);return rest;}));
	return neg;
}
/**
 * Reinstall, type-check, and execute one exact release under stock Cargo before and after relocation.
 *
 * @param options - Verified original build, immutable public callers, suite and independent registry input.
 */
export async function reinstallCargoRelease(options)
{
	const {suite,row,dir,source,file,example}=options,name=rustFixtures[suite][1],f=stem[suite];
	const env={LEAN_BRIDGE_CARGO: process.env.LEAN_BRIDGE_CARGO,LEAN_BRIDGE_RUSTC: process.env.LEAN_BRIDGE_RUSTC};
	for(const [k,version] of [["CARGO","cargo 1.90.0 "],["RUSTC","rustc 1.90.0 "]])assert.ok(execFileSync(env["LEAN_BRIDGE_"+k],["--version"],{encoding: "utf8"}).startsWith(version));
	const bounds=probes[suite]??example;assert.equal(sha256(source),row.facts.caller);
	if(suite==="structured-callables")assert.equal(sha256(bounds),row.facts.documentedSourceSha256);
	const programs=cargoNegativeSources(suite,file("tests/helpers/rust-"+f+"-install.mjs"),row.facts.rejected);
	const handoff=join(dir,"handoff"),{packages}=JSON.parse(await readFile(join(handoff,"package-set-receipt.json")));
	assert.equal(packages.length,1);const [pkg]=packages;assert.equal(pkg.name,name);assert.deepEqual(pkg.artifacts,[row.archive]);
	const vendor=JSON.parse(await readFile(join(dir,"vendor.json")));assert.equal(vendor.sha256,row.vendor);
	const deps={record: vendor,path: join(dir,"rust-dependencies.tar.gz")};
	const marker=(suite==="structured-callables"?"structured":f)+"-rust-ok:"+row.facts.checks+"\n";
	const check=(caller,edge)=>{
		assert.deepEqual([caller.stdout,caller.stderr,edge.stdout,edge.stderr],[marker,"","",""]);return [caller.stdout,edge.stdout];
	};
	const checkRejected=async(app,environment)=>{
		const actual=[];
		for(const {name,source,sourceSha256,code} of programs)
		{
			const relative="src/bin/"+name+".rs";await writeFile(join(app,relative),source,{flag: "wx"});
			const result=await captureCorpusCompiler(env.LEAN_BRIDGE_CARGO,["check","--offline","--locked","--bin",name,"--message-format=json"],app,environment);
			assert.equal(result.code,101,result.stderr);
			const diagnostics=result.stdout.trim().split("\n").map(line=>JSON.parse(line)).filter(d=>d.reason==="compiler-message"&&d.message.level==="error");
			assert.ok(diagnostics.length&&diagnostics.every(d=>d.message.code?.code===code&&d.message.spans.some(s=>s.is_primary&&s.file_name===relative)),result.stdout);
			actual.push({name,sourceSha256,code,diagnostics: diagnostics.length});
		}
		assert.deepEqual(actual,row.facts.rejected);return actual;
	};
	const root=await mkdtemp(join(tmpdir(),"lb-named-cargo-"));
	try
	{
		const trace=await namedCheckedCargo({root,handoff,pkg,source,bounds,env,deps,check,checkRejected});
		assert.equal(trace.inner,row.inner);assert.equal(trace.archive,row.archive.sha256);assert.equal(trace.registry,row.vendor);
		return trace;
	}
	finally
	{await rm(root,{recursive: true});}
}
