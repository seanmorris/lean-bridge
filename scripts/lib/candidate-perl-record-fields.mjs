/** @file Match the unchanged Perl record caller to each actual CPAN install, including the compiler-limited XS fallback. */
import assert from "node:assert/strict";
import { access,readFile,rename } from "node:fs/promises";
import { join,relative } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { copiedRecordShapes } from "./candidate-native-collection.mjs";
import { runVerifiedPerlInstall,perlProofConfigs } from "./candidate-perl-proof.mjs";
import { primitiveFields } from "../../tests/helpers/record-fixture.mjs";

export const perlRecordTitle="installed Perl arrays and records preserve copied values on both source paths";
const records=["Primitives","Empty","Single","Count","Pair","Reversed","Packet"];
/**
 * Check that the executed caller actually mutates scalar fields and checks the nested record.
 *
 * @param ir - Shipped binding IR.
 * @param source - Original public caller.
 */
export function perlRecordFields(ir,source)
{
	for(const term of ["use LeanBridge::Collections;","check(call('record_inspect', $record)","for my $i (1 .. $#fields)","check(!call('record_inspect', $changed)","values => [[$record], [], [$record, $record]]","my $out = call('record_shuffle', $packet);","same($out, LeanBridge::Collections::Packet->new","values => [[$record, $record], [], [$record]]"])
		assert.ok(source.includes(term),term);return copiedRecordShapes(ir);
}
/**
 * Compare the supplemental relocated process with the original tested ABI, result and package payloads.
 * XS binaries can be locally compiled in fallback mode; the native Lean payload cannot change.
 *
 * @param row - Original candidate collection test's report for this ABI.
 * @param result - Public stdout, with only the absolute install prefix removed.
 * @param configuration - Exact Perl version and thread mode.
 * @param mode - CPAN delivery mode.
 */
export function checkPerlRecordObservation(row,result,configuration,mode)
{
	assert.ok(perlProofConfigs.includes(configuration) && ["prebuilt-only","build-xs"].includes(mode));
	const [version,threads]=configuration.split("-");assert.deepEqual([row.perl,row.threaded,row.recordTypes],["v"+version,threads==="threaded",records]);
	for(const k of ["sourceRemovedBeforeInstallation","producerHandoffRemoved","installedPodChecked","isolatedCompiledFaultProbe","offlineInstall","compilerFreeExecution","relocatedInstallation","publicApiOnly","repeatExecution","installedFilesUnchanged"]) assert.equal(row[k],true,k);
	assert.ok(row.faults.checks>100);assert.deepEqual([row.faults.partial_inputs,row.faults.host_exceptions,row.faults.reentrant_fields],[32,8,3]);
	assert.ok(row.checks>100000 && row.calls>3000 && row.rejected>100);
	assert.deepEqual(row.primitives.map(p=>p.name),Object.values(primitiveFields));assert.ok(row.primitives.every(p=>p.checks>0 && p.rejected_cases>0));
	const {api,native_libraries: libraries,...values}=result;
	const expected={checks: row.checks,calls: row.calls,rejected: row.rejected,primitives: row.primitives,record_types: records,reentrant_arrays: 3,perl: row.perl,threaded: row.threaded,word_bits: 64};
	assert.deepEqual(values,expected);assert.match(api,/^[a-z0-9][\w.-]*\/LeanBridge\/Collections\.pm$/u);assert.ok(row.installedFiles[api]);
	assert.equal(Object.keys(libraries).length,5);assert.deepEqual(Object.keys(libraries).sort(),Object.keys(row.nativeLibraries).sort());
	const arch=api.split("/")[0]+"/",names=Object.keys(libraries).map(k=>{assert.ok(k.startsWith(arch));return k.slice(arch.length);});
	for(const k of ["auto/LeanBridge/Collections/Collections.so","auto/LeanBridge/Runtime/Runtime.so","LeanBridge/Runtime/native/liblean_bridge_native.so","LeanBridge/Runtime/native/libleanshared.so"]) assert.ok(names.includes(k),k);
	assert.equal(names.filter(k=>/^LeanBridge\/Collections\/native\/libcomponent_[a-f0-9]+\.so$/u.test(k)).length,1);
	for(const [k,h] of Object.entries(libraries))
	{
		assert.match(h,/^[a-f0-9]{64}$/u);assert.equal(row.nativeLibraries[k],row.installedFiles[k].sha256);
		if(mode==="prebuilt-only" || !k.includes("/auto/")) assert.equal(h,row.nativeLibraries[k],k);
	}
	return sha256(canonicalJson(expected));
}
/**
 * Bind the public observations to the actual traced install, including locally generated XS.
 *
 * @param reference - Original candidate test result for precisely this ABI.
 * @param row - Relocated supplemental caller and interpreter.
 * @param files - Installed file manifest already authenticated against both CPAN package traces.
 */
export function verifyPerlRecordInstall(reference,row,files)
{
	const {configuration,mode,result}=row;
	assert.deepEqual([row.relocated,row.interpreter.executableSha256],[true,reference.perlSha256]);
	const semantic=checkPerlRecordObservation(reference,result,configuration,mode);
	assert.equal(semantic,row.semantic);
	assert.deepEqual(files["lib/perl5/"+result.api],reference.installedFiles[result.api]);
	for(const [k,digest] of Object.entries(result.native_libraries)) assert.equal(files["lib/perl5/"+k]?.sha256,digest,k);
	return semantic;
}

/**
 * Run the original consumer before and after moving the whole installation; compare every loaded file to disk.
 *
 * @param input - Exact interpreter, archive pair, recorded original result and install configuration.
 */
export function runPerlRecordInstall(input)
{
	const {caller,command,mode,configuration,reference}=input;
	return runVerifiedPerlInstall(input,"LeanBridge::Collections",async({root,env,runCopied,interpreter})=>{
		assert.equal(input.independentHost??reference.perlSha256,interpreter.executableSha256);assert.equal(reference.consumerSha256,sha256(caller));
		const invoke=async dir=>{
			const lib=join(dir,"installed/lib/perl5"),run=await runCopied(command,["consumer.pl"],dir,{...env,PERL5LIB: lib});
			assert.equal(run.stderr,"");const r=JSON.parse(run.stdout);assert.ok(r.api.startsWith(lib+"/"));r.api=relative(lib,r.api);
			const semantic=checkPerlRecordObservation(reference,r,configuration,mode);
			assert.equal(sha256(await readFile(join(lib,r.api))),reference.installedFiles[r.api].sha256);
			for(const [path,hash] of Object.entries(r.native_libraries)) assert.equal(sha256(await readFile(join(lib,path))),hash);
			return {result: r,semantic};
		};
		const original=await invoke(root),moved=root+"-relocated";await assert.rejects(access(moved),{code: "ENOENT"});
		await rename(root,moved);await assert.rejects(access(root),{code: "ENOENT"});assert.deepEqual(await readFile(join(moved,"consumer.pl")),caller);
		assert.deepEqual(await invoke(moved),original);return {prefix: join(moved,"installed"),observation: {...original,relocated: true}};
	});
}
