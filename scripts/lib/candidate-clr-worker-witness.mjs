/** @file The frozen .NET worker review is an author input, not an installed candidate receipt. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
export const clrWorkerTestTitle="published CLR host contracts carry live C# objects through Lean tasks and streams";
/**
 * A literal # is escaped by node:test in the TAP name. Keep raw TAP bytes intact for authentication.
 *
 * @param bytes - Original archive or receipt bytes.
 */
export function clrWorkerTapResults(bytes)
{
	const tap=bytes.toString();checkCorpusTap(tap,clrWorkerTestTitle.replaceAll("#","\\#"));
	const found=tap.split("\n").filter(l=>l.startsWith("# {")).map(l=>JSON.parse(l.slice(2)));
	assert.equal(found.length,2);return found;
}
export const clrWorkerReview="8f6794cb191b952a2f573e511cd4e41f140c2db56e2dbac55db4b40cf29379d8";
export const clrWorkerClient="4bb58774589bdda1c793c23c2efd43741f536afe8d6326eb3f6fce337f127fd1";
export const clrWorkerPositions=["parameter","result","callback-parameter","callback-result"];
export const clrWorkerTest="tests/helpers/dotnet-worker-packages.mjs";
export const clrWorkerFiles=[
	clrWorkerTest
	, "LICENSE"
	, "config/cli-package.v1.json"
	, ...["native-host-import-check","dotnet-worker-project","dotnet-worker-release","dotnet-host-installed","native-effect-consumers"].map(n=>"tests/helpers/"+n+".mjs")
	, ...["consumer.rb","lakefile.toml","lean-bridge.exports.json","lean-bridge.hosts.json","lean-toolchain","nominals.rb","scalars.rb","Workshop.lean"].map(n=>"tests/fixtures/ruby-host-meter/"+n)
	, "tests/fixtures/dotnet-host-workers/Workers.lean"
	, "tests/fixtures/dotnet-host-workers/Installed.cs"
	, "tests/fixtures/dotnet-sync-io/Audit.cs"];
/**
 * Bind the worker caller to its original source files.
 *
 * @param get - Read the named input from the candidate.
 * @param repaired - Select the repaired release inputs.
 */
export function clrWorkerSourceWitness(get,repaired=false)
{
	const inputs=Object.fromEntries(clrWorkerFiles.map(f=>[f,sha256(get(f))])),client=inputs["tests/fixtures/dotnet-host-workers/Installed.cs"];assert.equal(client,clrWorkerClient);
	const text=get("tests/fixtures/dotnet-host-workers/Installed.cs").toString();
	for(const statement of ["!ReferenceEquals(x, other)","ReferenceEquals(a.IdentityNow(x), x)","(x, other), (other, x)","ReferenceEquals(arg, input) && !ReferenceEquals(arg, expected)","return expected;","ReferenceEquals(actual, expected) && !ReferenceEquals(actual, input)","Check(distinctCalls == 2)"])assert.ok(text.includes(statement),statement);
	for(const route of ["ordinary","reviewed"])
	{
		const old=JSON.parse(get("docs/evidence/dotnet-host-object-positions-20261126/"+route+".json"));assert.deepEqual([old.route,old.clientSha256,old.publicIrSha256,old.positions],[route,client,clrWorkerReview,clrWorkerPositions]);
	}
	const notes=get("docs/evidence/dotnet-worker-packages-20261124.md").toString();assert.ok(notes.includes(clrWorkerReview)&&notes.includes("local archive hashes, not NuGet.org or hosted CI receipts"));
	const earlier={...inputs};
	if(repaired)
	{
		// The CLI file list and an unrelated C/C++ consumer changed; the original C# client and publisher did not.
		for(const [path,before,after] of [
			["config/cli-package.v1.json","b09add4dc15c917a44d1d9c7e72bcefcc3733db09d9500d29aaa6860986f32e7","087cc0e240cc47ff61e0525a29f8e048dadc6c1d5e22c8ac5d267f6cf8e1e5d5"]
			, ["tests/helpers/native-effect-consumers.mjs","7a2b3469f976d29de40b044f48317576d5553e331f2b2b1d87d294a6c1801651","3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285"]
		]){assert.equal(inputs[path],after,path);earlier[path]=before;}
	}
	assert.equal(sha256(canonicalJson(earlier)),"dc4e684664ad0e48675d2d672f7af989cf2230601c0497e4109933557206cffa");
	return inputs;
}
/**
 * Check the public CLR worker operations and types.
 *
 * @param ir - Public binding IR for this author route.
 */
export function clrWorkerPublicContract(ir)
{
	const decl=name=>{const all=ir.declarations.filter(d=>d.source.declaration==="Workers."+name);assert.equal(all.length,1,name);return all[0];};
	const direct=decl("identityNow"),relay=decl("relay"),box=direct.parameters[0].type;
	assert.equal(box.kind,"named");assert.equal(direct.parameters.length,1);assert.deepEqual(direct.result.type,box);assert.equal(relay.parameters.length,2);assert.deepEqual(relay.parameters[0].type,box);
	const callbacks=ir.types.filter(t=>t.id===relay.parameters[1].type.id);assert.equal(callbacks.length,1);const [cb]=callbacks;assert.equal(cb.kind,"callback");assert.deepEqual(cb.callable.parameters.map(p=>p.type),[box]);assert.deepEqual(cb.callable.result.type,box);
	return {box: box.id,callback: cb.id,positions: clrWorkerPositions};
}
/**
 * Verify the sequence of observed CLR worker calls.
 *
 * @param lines - Recorded application output lines.
 */
export function checkClrWorkerRuns(lines)
{
	assert.equal(lines.length,5);
	for(const [i,order] of ["ab","ba"].entries())
	{
		// The scheduler may have completed retirement by the first sample; only a nonzero final count is a failure.
		assert.match(lines[i*2],new RegExp("^"+order+": retired native drain: (?:0|[1-9][0-9]*) -> 0$","u"));
		assert.equal(lines[i*2+1],order+": worker identity, callbacks, errors, cursors, cancellation, binding isolation and shared retirement");
	}
	assert.equal(lines[4],"owner shutdown cancelled outstanding work; both bindings survived");return true;
}
