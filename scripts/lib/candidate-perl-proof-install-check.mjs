/** @file Check CPAN traces against the delivered archive and the observed installed file tree. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { assertCheckedRecordPerlIdentity } from "../../tests/helpers/checked-record-perl-install.mjs";
import { readClosedPackageTarGz } from "../../tests/helpers/closed-package-tar.mjs";
import { checkPerlEvidenceModule,perlProofBoundarySha256,requireProofPerlVariants } from "./candidate-perl-proof.mjs";
import {perlCursorSealedEntry,perlOwnedRecordSealedEntry,perlPairSealedEntry,perlTariffSealedEntry,perlWorkerSealedEntry} from "./candidate-perl-worker-seal.mjs";

/**
 * Authenticate the complete tar namespace and the model tied to the proof checker.
 *
 * @param records - Original route's records.
 * @param pkg - One verified package-set entry.
 * @param build - Equal first and second build facts.
 * @param componentModule - Expected installed component namespace.
 * @param inspect - Verify the distribution contents before accepting the package.
 */
export async function perlProofArchive(records,pkg,build,componentModule="LeanBridge::DirectProofErasure",inspect)
{
	const result=await verifiedPerlDistribution(join(records,"handoff"),pkg,componentModule,inspect);
	const [a]=pkg.artifacts;assert.equal(a.sha256,build.archives[a.path]);
	if(pkg.role==="component")assert.deepEqual([result.manifest.files["model.json"],result.manifest.files["binding-ir.json"]],[build.modelSha256,build.bindingIrFileSha256]);
	return result;
}
/**
 * Inspect a CPAN distribution and verify its published module.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param pkg - Package record from the release receipt.
 * @param componentModule - Expected public CPAN module name.
 * @param inspect - Inspect the recorded producer output.
 */
export async function verifiedPerlDistribution(handoff,pkg,componentModule,inspect)
{
	assert.equal(pkg.artifacts.length,1); const [a]=pkg.artifacts, root=pkg.name+"-"+pkg.version;
	assert.equal(a.path,"archives/"+root+".tar.gz");
	const bytes=await readFile(join(handoff,a.path)); assert.equal(bytes.length,a.bytes); assert.equal(sha256(bytes),a.sha256);
	const files=readClosedPackageTarGz(bytes,{root}), manifest=JSON.parse(files.get("lean-bridge-package.json"));
	files.delete("lean-bridge-package.json"); assert.deepEqual([...files.keys()].sort(),Object.keys(manifest.files).sort());
	for(const [p,data] of files) assert.equal(sha256(data),manifest.files[p],p);
	assert.deepEqual([manifest.backend,manifest.ecosystem,manifest.distribution,manifest.version,manifest.nativeRuntimeIdentity],["perl","cpan",pkg.name,pkg.version,pkg.runtimeIdentity]);
	checkPerlEvidenceModule(componentModule,{archive: true});
	assert.equal(manifest.module,pkg.role==="component" ? componentModule : "LeanBridge::Runtime");
	requireProofPerlVariants(manifest);
	if(pkg.role==="runtime")assert.equal(manifest.files["lib/LeanBridge/Runtime/runtime.json"],pkg.runtimeIdentity);
	if(inspect)await inspect(files,manifest);
	return {manifest,archive: a.sha256};
}

/**
 * Replay the receipt derivation against the exact variant, payload and installed hashes.
 *
 * @param input - One recorded install, its role-specific package, and authenticated installed-file inventory.
 */
export function checkProofPerlTrace(input)
{
	const {manifest,installation,trace,files,identity,mode}=input, operation=mode==="prebuilt-only" ? "prebuilt-xs" : "generated-xs-only";
	assert.deepEqual([trace.schemaVersion,trace.ecosystem,trace.operation,trace.nativePayloadUnchanged,trace.runtimeIdentity],[1,"cpan",operation,true,manifest.runtimeIdentity]);
	assert.equal(installation.operation,operation); assert.equal(installation.schemaVersion,1);
	const abi=installation.abi;
	for(const k of ["archname","useithreads","usemultiplicity","ivsize","ptrsize"]) assert.equal(abi[k],identity[k]??"");
	assert.equal(abi.api_version,identity.version.split(".")[1]); assert.equal(abi.api_revision,"5");
	const variant=manifest.prebuilt.find(v=>canonicalJson(v.abi)===canonicalJson(abi)); assert.ok(variant);
	const relative=manifest.module.replaceAll("::","/"), stem=relative.split("/").at(-1), suffix=relative+"/install-receipt.json";
	const matches=Object.keys(files).filter(f=>f.endsWith("/"+suffix)); assert.equal(matches.length,1);
	const base=matches[0].slice(0,-suffix.length);
	// Build.pm writes compact sorted JSON::PP with a newline. The producer also
	// retains the decoded receipt in canonical (indented) evidence JSON.
	const encoded=JSON.stringify(JSON.parse(canonicalJson(installation)))+"\n";
	assert.deepEqual(files[matches[0]],{bytes: Buffer.byteLength(encoded),sha256: sha256(encoded)});
	assert.ok([input.workerLoader,input.tariffLoader,input.pairLoader,input.cursorLoader,input.ownedRecordLoader].filter(x=>x!==undefined).length<=1);
	const sealed=input.ownedRecordLoader!==undefined?perlOwnedRecordSealedEntry(manifest,input.ownedRecordLoader,installation.outputSha256)
		:input.cursorLoader!==undefined?perlCursorSealedEntry(manifest,input.cursorLoader,installation.outputSha256)
			:input.pairLoader!==undefined?perlPairSealedEntry(manifest,input.pairLoader,installation.outputSha256)
				:input.tariffLoader!==undefined?perlTariffSealedEntry(manifest,input.tariffLoader,installation.outputSha256)
					:input.workerLoader!==undefined?perlWorkerSealedEntry(manifest,input.workerLoader,installation.outputSha256):null;
	const original=Object.entries(manifest.files).filter(([p])=>p.startsWith("lib/")).map(([p,sha256])=>sealed?.path===p.slice(4)?sealed:{path: p.slice(4),sha256,origin: "prepared-payload"});
	assert.deepEqual(trace.files,[...original,{path: "auto/"+relative+"/"+stem+".so",sha256: installation.outputSha256,origin: operation}]);
	for(const f of trace.files) assert.equal(files[base+f.path]?.sha256,f.sha256);
	if(mode==="prebuilt-only") assert.equal(installation.outputSha256,manifest.files[variant.path]);
	else
	{
		assert.equal(installation.sourceSha256,manifest.files[manifest.xs]); assert.equal(installation.runtimeIdentity,manifest.runtimeIdentity);
		assert.match(installation.generatedCSha256,/^[a-f0-9]{64}$/u); assert.equal(installation.commands.length,2);
		const [cc,ld]=installation.commands; assert.deepEqual(cc.filter(arg=>arg.endsWith(".c")),["_xs-build/"+stem+".c"]);
		assert.ok(cc.includes("-c")); assert.ok(ld.includes("_xs-build/"+stem+".o") && ld.includes("_xs-build/"+stem+".so"));
		for(const command of [cc[0],ld[0]]) assert.match(command,/^(?:\/usr\/bin\/)?(?:cc|gcc|x86_64-linux-gnu-gcc)$/u);
	}
}

/**
 * Authenticate the original caller, interpreter, boundary checks and both install traces.
 *
 * @param input - Expected ABI/mode/fixture, directory and package pair.
 */
export async function qualifyProofPerlInstall(input)
{
	const {row}=await qualifyPerlTracePair(input);assert.equal(row.probe,perlProofBoundarySha256);
	assert.deepEqual([row.first,row.relocated,row.extra],["direct-proof-perl:1005\n",true,"bounds:3,arity:1,recovery:42\n"]);
	return row;
}

/**
 * Recompute the installed file digests and receipt/trace chains for both distributions on one Perl.
 *
 * @param input - Expected caller, original archives, mode, interpreter and record directory.
 */
export async function qualifyPerlTracePair(input)
{
	const {dir,configuration,mode,caller,packages}=input;
	const json=async name=>{const bytes=await readFile(join(dir,name+".json")),v=JSON.parse(bytes);
		assert.equal(bytes.toString(),canonicalJson(v)); return v;};
	const row=await json("report"), files=await json("installed-files");
	assert.deepEqual([row.configuration,row.mode,row.caller,row.files],[configuration,mode,caller,sha256(canonicalJson(files))]);
	assert.equal(row.interpreter.configuration,configuration); assertCheckedRecordPerlIdentity(configuration,row.interpreter.identity);
	assert.match(row.interpreter.executableSha256,/^[a-f0-9]{64}$/u);
	const abis=[];for(const role of ["runtime","component"])
	{
		const {manifest,archive}=packages[role], trace=await json(role+"-trace"), installation=await json(role+"-install");
		checkProofPerlTrace({manifest,installation,trace,files,identity: row.interpreter.identity,mode,tariffLoader: packages[role].tariffLoader});
		abis.push(installation.abi);
		assert.deepEqual(row.traces[role],{archive,receipt: sha256(canonicalJson(installation)),trace: sha256(canonicalJson(trace)),operation: installation.operation});
	}
	return {row,abis};
}
