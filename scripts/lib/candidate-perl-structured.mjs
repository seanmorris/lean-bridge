/** @file Verify a real structured callback in each CPAN ABI and installation mode. */
import assert from "node:assert/strict";
import {access,readFile,rename} from "node:fs/promises";
import {join,relative} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callableCorpusPositions,corpusShapes} from "./candidate-callable-positions.mjs";
import {perlProofConfigs,perlProofModes,runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";

export const perlStructuredTitle="Perl original CPAN archives execute structured callbacks and closures on both source paths";
export const structuredPerlSources=["perl-values.pl","perl.pl"];
/**
 * Match the original two source fragments to the exact bytes installed as the caller.
 *
 * @param from - Reader for an original named Perl source file.
 */
export function structuredPerlCaller(from)
{
	const parts=structuredPerlSources.map(n=>from(n));return {caller: Buffer.from(parts.map(b=>b.toString()).join("\n")),sources: Object.fromEntries(parts.map((b,i)=>[structuredPerlSources[i],sha256(b)]))};
}
/**
 * Attribute callback position to the actual parameter/result type in the packaged contract.
 *
 * @param ir - Packaged binding model.
 * @param caller - Concatenation of the original caller and value constructors.
 */
export function perlStructuredPositions(ir,caller)
{
	for(const t of ["use LeanBridge::Structured;","for my $shape (qw(array list option result tuple record variant alias))","map { exported($_ . '_' . $shape) } qw(call twice make)","++$invoked; same($_[0], $value, 1);","return $other;","same($result, $other, 1);","same($_[0], $step ? $other : $value, 1);","return ++$step == 1 ? $other : $third;","original exception object","invalid input rejected before callback","expired callback never executes"]) assert.ok(caller.includes(t),t);
	return callableCorpusPositions(ir,false);
}
/**
 * Validate observations before and after relocation. Only locally built XS may differ
 * from the prebuilt XS; all five loaded libraries must still match the install trace.
 *
 * @param ref - Candidate's original installed result on the same ABI.
 * @param observation - Supplemental public caller output with relative library paths.
 * @param configuration - Pinned Perl ABI configuration.
 * @param mode - CPAN installation mode.
 */
export function checkPerlStructuredResult(ref,observation,configuration,mode)
{
	assert.ok(perlProofConfigs.includes(configuration) && perlProofModes.includes(mode));
	assert.deepEqual([ref.hostVersion,ref.abi.useithreads],[configuration.split("-")[0],configuration.endsWith("-threaded")?"define":""]);
	for(const k of ["offlineInstall","compilerFreeExecution","relocatedInstallation","handoffRemovedBeforeExecution","publicCallsUninstrumented","repeatExecution","installedFilesUnchanged","installedPodChecked","sourceRemovedBeforeInstallation","producerInputsUnchanged"]) assert.equal(ref[k],true,k);
	assert.deepEqual(ref.shapes.map(v=>v.shape),corpusShapes);
	assert.ok(ref.checks>50000 && ref.calls>1000 && ref.rejected>250 && ref.shapes.every(v=>v.checks>500 && v.calls>100 && v.rejected>=37));
	assert.deepEqual(ref.documentation,{path: "docs/consume/perl.md",sourceSha256: "c5dceab907ca3050f987b0f37e2de64079625e022dab8380e9319498be52c532",stdout: "copied\n2\n",stderr: "",installedPublicApi: true});
	assert.ok(ref.faults.failures>0);for(const k of ["liveCallbacks","liveIdentities","liveOwners","liveScopes"]) assert.equal(ref.faults[k],0,k);
	const {api,nativeLibraries,...actual}=observation,expected=Object.fromEntries(["schemaVersion","checks","calls","rejected","shapes","hostVersion","wordBits","abi","abiKey"].map(k=>[k,ref[k]]));
	assert.equal(expected.schemaVersion,1);assert.equal(expected.wordBits,64);assert.deepEqual(actual,expected);
	assert.equal(actual.abiKey,sha256(JSON.stringify(Object.fromEntries(Object.keys(actual.abi).sort().map(k=>[k,actual.abi[k]])))));
	assert.equal(api,ref.apiPath);assert.match(api,/^[\w.-]+\/LeanBridge\/Structured\.pm$/u);
	const arch=api.split("/")[0]+"/",paths=Object.keys(nativeLibraries).sort();assert.deepEqual(paths,Object.keys(ref.nativeLibraries).sort());assert.equal(paths.length,5);
	for(const tail of ["auto/LeanBridge/Structured/Structured.so","auto/LeanBridge/Runtime/Runtime.so","LeanBridge/Runtime/native/libleanshared.so","LeanBridge/Runtime/native/liblean_bridge_native.so"]) assert.ok(paths.includes(arch+tail));
	assert.equal(paths.filter(p=>p.startsWith(arch) && /^LeanBridge\/Structured\/native\/libcomponent_[a-f0-9]+\.so$/u.test(p.slice(arch.length))).length,1);
	for(const p of paths)
	{
		assert.match(nativeLibraries[p],/^[a-f0-9]{64}$/u);assert.equal(ref.installedFiles[p].sha256,ref.nativeLibraries[p]);
		if(mode==="prebuilt-only" || !p.includes("/auto/")) assert.equal(nativeLibraries[p],ref.nativeLibraries[p]);
	}
	return sha256(canonicalJson(expected));
}
/**
 * Verify that all five mapped DSOs belong to the separately traced installation.
 *
 * @param ref - Original installed reference for this ABI.
 * @param row - Relocation observations and interpreter identity.
 * @param files - Independently verified files from this install.
 */
export function verifyPerlStructuredInstall(ref,row,files)
{
	assert.deepEqual([row.relocated,row.interpreter.executableSha256],[true,ref.perlSha256]);
	const digest=checkPerlStructuredResult(ref,row.result,row.configuration,row.mode);assert.equal(digest,row.semantic);
	assert.deepEqual(files["lib/perl5/"+row.result.api],ref.installedFiles[row.result.api]);
	for(const [p,h] of Object.entries(row.result.nativeLibraries)) assert.equal(files["lib/perl5/"+p]?.sha256,h);
	return digest;
}
/**
 * Install the exact original pair and run the unmodified public caller in two deployment locations.
 *
 * @param input - Pinned interpreter, handoff, caller, reference result and installation mode.
 */
export function runPerlStructuredInstall(input)
{
	const {reference: ref,caller,mode,configuration,command}=input;
	return runVerifiedPerlInstall(input,"LeanBridge::Structured",async({root,env,runCopied,interpreter,abis})=>{
		assert.equal(input.independentHost??ref.perlSha256,interpreter.executableSha256);
		assert.deepEqual(abis,[ref.abi,ref.abi]);
		const invoke=async dir=>{
			const lib=join(dir,"installed/lib/perl5"),x=await runCopied(command,["consumer.pl"],dir,{...env,PERL5LIB: lib});
			assert.equal(x.stderr,"");const result=JSON.parse(x.stdout);assert.ok(result.api.startsWith(lib+"/"));result.api=relative(lib,result.api);
			const semantic=checkPerlStructuredResult(ref,result,configuration,mode);
			assert.equal(sha256(await readFile(join(lib,result.api))),ref.installedFiles[result.api].sha256);
			for(const [p,h] of Object.entries(result.nativeLibraries)) assert.equal(sha256(await readFile(join(lib,p))),h);
			return {result,semantic};
		};
		const observed=await invoke(root),moved=root+"-relocated";await assert.rejects(access(moved),{code: "ENOENT"});await rename(root,moved);
		await assert.rejects(access(root),{code: "ENOENT"});assert.deepEqual(await readFile(join(moved,"consumer.pl")),caller);assert.deepEqual(await invoke(moved),observed);
		return {prefix: join(moved,"installed"),observation: {...observed,relocated: true}};
	});
}
