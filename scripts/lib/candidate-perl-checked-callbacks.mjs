/** @file Bind the original Perl caller to the two distributions, both install modes and every real interpreter. */
import assert from "node:assert/strict";
import {lstat,mkdir,readFile,rename,writeFile} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkProofPerlTrace,verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
import {traceInstalledPerlPair} from "./candidate-perl-recursive-install.mjs";
import {languageFinContract} from "./candidate-language-fin.mjs";

const hash=v=>sha256(canonicalJson(v));
export const perlCallbackCases=Object.freeze({
	fin: {checks: 31,calls: 5,rejected: 5,module: "ReviewedCallbacks"}
	, subtype: {checks: 34,calls: 5,rejected: 6,module: "CallbackSubtypes"}
});
/**
 * Identify the installed Perl callback positions.
 */
export const perlCallbackInstallKeys=()=>perlProofConfigs.flatMap(c=>perlProofModes.map(m=>c+"/"+m));
export const perlCallbackPins={
	fin: {inputs: "16afa0d5bc9648de32a7168a2001fde9550b246599477d60c73e53866b5147f7",caller: "39d1b9990cd1cf2b5cf5d57e98bc1358f2c75d1f3b6b9b0d2179f7745194c586",trees: ["59398b4a283e48b2d300a30120e73309ede804da0fba2be5ff98196c3b1f3749","a1fc6eae0e1de03236677042fb71b061ec54eb2514252ce03d55f118b89b3807"]}
	, subtype: {inputs: "06f74093ab051e239c6794eb232ed94e040223f4aba5f9a3439ab5d6ffab35e5",caller: "18d643cd60377d27374dfb9ce1c7ca0c6996891f83ea1bc18cd239f31d9cea0f",trees: ["c6d7be7b65b92bef56f53c3f1973ff4b8fef3b983b3206576ad0c6f0714d0c07","e3df00dc7b43ea8b666ca3edc007e64e100f9b82c24e044e8346b9b5bf4e98be"]}
};
/**
 * Interpret the checked callback client output.
 *
 * @param kind - Selected case or artifact type.
 * @param output - Captured application output.
 */
export function perlCallbackOutcome(kind,output)
{
	const {checks,calls,rejected}=perlCallbackCases[kind];assert.deepEqual(output,{schemaVersion: 1,checks,calls,rejected});return output;
}
/**
 * Observe the original executions; after the second, move the installed modules again and rerun the unchanged caller.
 *
 * @param options - Original callback application and temporary deployment paths.
 * @param options.kind - Selected case or artifact type.
 * @param options.folder - Working directory for the trial.
 * @param options.scratch - Temporary workspace for the replay.
 * @param options.caller - Downstream worker application to install.
 * @param original - Original application or control.
 * @param clean - Environment used for the clean consumer run.
 */
export function observePerlCallbackRuns({kind,folder,scratch,caller},original,clean)
{
	const counts=new Map();
	/**
	 * Record the checked Perl callback execution and forward the client invocation.
	 *
	 * @param command - Selected Perl executable.
	 * @param args - Arguments for the callback client.
	 * @param consumer - Consumer working directory.
	 * @param env - Environment containing the installed modules.
	 */
	return async function run(command,args,consumer,env){
		const result=await original(command,args,consumer,env);
		if(args.length!==1||args[0]!=="check.pl")return result;
		const count=(counts.get(consumer)??0)+1;counts.set(consumer,count);assert.ok(count<=2);
		const spec=perlCallbackCases[kind],routeRoot=dirname(consumer),route=basename(routeRoot);
		assert.ok(["ordinary","reviewed"].includes(route));
		for(const f of ["author","handoff"])await assert.rejects(lstat(join(routeRoot,f)),{code: "ENOENT"});
		await assert.rejects(lstat(join(consumer,"installed")),{code: "ENOENT"});
		const old=join(consumer,"relocated"),lib=join(old,"lib/perl5");
		assert.deepEqual(env,{...clean,PERL5LIB: lib});assert.equal(sha256(await readFile(join(consumer,"check.pl"))),caller);
		assert.equal(result.stderr,"");const before=perlCallbackOutcome(kind,JSON.parse(result.stdout));if(count===1)return result;
		const pair=await traceInstalledPerlPair({consumer,perl: command,lib,route,handoff: join(folder,"evidence",route,"handoff"),scratch,component: spec.module});
		const moved=join(consumer,"moved-again");await rename(old,moved);
		try
		{
			await assert.rejects(lstat(old),{code: "ENOENT"});
			const repeated=await original(command,args,consumer,{...clean,PERL5LIB: join(moved,"lib/perl5")});
			assert.equal(repeated.stderr,"");assert.deepEqual(perlCallbackOutcome(kind,JSON.parse(repeated.stdout)),before);
			const root=join(folder,"installs",route,pair.configuration);await mkdir(root,{recursive: true});
			await writeFile(join(root,pair.mode+".json"),canonicalJson({...pair,caller,observations: [before,JSON.parse(repeated.stdout)]}),{flag: "wx"});
		}finally
		{
			// The frozen acceptance still inventories the original location after its second run.
			await rename(moved,old);
		}
		return result;
	};
}

/**
 * Validate a Perl callback route against its installed callers.
 *
 * @param root - Root directory for this isolated replay.
 * @param kind - Selected case or artifact type.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param report - Recorded results for this route.
 * @param traces - Recorded module loading traces.
 * @param source - Source of the downstream client.
 */
export async function checkPerlCallbackRoute(root,kind,route,report,traces,source)
{
	const author=source.authors[route],spec=perlCallbackCases[kind],module="LeanBridge::"+spec.module;
	const {result,receipt}=await (await source.load("src/release/package-set-receipt.mjs")).readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
	assert.deepEqual([receipt.source.treeSha256,result.archives,receipt.profiles.length],[author.tree,2,1]);
	const [profile]=receipt.profiles;assert.equal(profile.id,"native-library-v1");
	assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["component","runtime"]);
	const archives=receipt.packages.map(p=>p.artifacts[0].path),{nativeArtifactPaths}=await source.load("src/build/native-artifacts.mjs");
	assert.deepEqual(await nativeArtifactPaths(root),[...archives,"package-set-receipt.json","package-set-receipt.json.sha256"].sort());
	const packages={},manifests={};
	for(const p of receipt.packages)
	{
		assert.deepEqual([p.target,p.ecosystem,p.profile,p.runtimeIdentity,p.runtimeDelivery],["cpan","cpan",profile.id,profile.runtimeIdentity,p.role==="component"?"dependency":"provided"]);
		const {manifest: m}=await verifiedPerlDistribution(root,p,module,(files,m)=>{
			const metadata=JSON.parse(files.get("META.json"));
			for(const phase of ["configure","runtime"])assert.equal(metadata.prereqs[phase].requires["LeanBridge::Runtime"],p.role==="component"?"== "+m.runtimeVersion:undefined);
			if(p.role!=="component")return;
			const model=JSON.parse(files.get("model.json")),ir=JSON.parse(files.get("binding-ir.json")),id=model.sourceIdentity;
			assert.deepEqual(ir,model.bindingIr);assert.deepEqual([model.bindingIrSha256,hashBindingIr(ir)],[profile.bindingIrSha256,profile.bindingIrSha256]);
			assert.deepEqual(source.checkContract(ir),source.contract);
			if(kind==="fin")assert.deepEqual(languageFinContract(ir),languageFinContract(source.review));
			assert.deepEqual([id.sourceTreeSha256,sha256(id.exportConfigurationSource),id.reviewedBindingIr?sha256(id.reviewedBindingIr.source):null],[author.tree,author.configuration,author.review]);
			assert.deepEqual(id.modules.filter(d=>d.module===spec.module).map(d=>d.source.sha256),[author.source]);
			assert.ok(files.has("lib/LeanBridge/"+spec.module+".pm")&&files.has(m.xs));
		});manifests[p.role]=m;packages[p.role]={name: p.name,version: p.version,requires: p.requires,runtime: p.runtimeIdentity,archive: p.artifacts[0],manifest: hash(m),fileSet: hash(m.files)};
	}
	assert.deepEqual([packages.component.name,packages.component.version,packages.component.requires,packages.runtime.requires],["LeanBridge-"+spec.module,"1.000",[{ecosystem: "cpan",name: packages.runtime.name,version: packages.runtime.version}],[]]);
	assert.equal(manifests.component.runtimeIdentity,manifests.runtime.runtimeIdentity);
	assert.equal(manifests.component.runtimeVersion,packages.runtime.version);
	const all=report.reports.filter(r=>r.route===route),keys=perlCallbackInstallKeys();assert.equal(all.length,8);
	assert.deepEqual(Object.keys(traces).sort(),[...keys].sort());
	const observed=[];for(const [i,key] of keys.entries())
	{
		const row=all[i],w=traces[key],[configuration,mode]=key.split("/");
		assert.deepEqual([w.configuration,w.interpreter.configuration,w.mode,row.mode,row.hostVersion,row.perlSha256],[configuration,configuration,mode,mode,"v"+configuration.split("-")[0],w.interpreter.executableSha256]);
		assertCheckedRecordPerlIdentity(configuration,w.interpreter.identity);assert.equal(w.caller,source.callers.perl);
		assert.deepEqual(row.packages,receipt.packages);assert.equal(row.bindingIrSha256,profile.bindingIrSha256);
		const out=perlCallbackOutcome(kind,{schemaVersion: row.schemaVersion,checks: row.checks,calls: row.calls,rejected: row.rejected});
		assert.deepEqual(w.observations,[out,out]);for(const f of ["sourceRemovedBeforeInstallation","handoffRemovedBeforeExecution","relocated","repeated"])assert.equal(row[f],true,f);
		for(const role of ["runtime","component"])
		{
			const t=w.roles[role];assert.equal(t.archive,packages[role].archive.sha256);assert.equal(t.originalSha256,row.installedFiles[t.receiptFile].sha256);
			checkProofPerlTrace({manifest: manifests[role],installation: t.installation,trace: t.trace,files: row.installedFiles,identity: w.interpreter.identity,mode});
		}
		assert.deepEqual(w.roles.runtime.installation.abi,w.roles.component.installation.abi);
		observed.push({configuration,mode,abi: w.roles.component.installation.abi,interpreter: row.perlSha256,outcome: out});
	}
	assert.equal(new Set(observed.map(r=>r.interpreter)).size,4);
	return {route,tree: author.tree,receipt: result.receiptSha256,binding: profile.bindingIrSha256,runtime: profile.runtimeIdentity,packages,caller: source.callers.perl,observed};
}
