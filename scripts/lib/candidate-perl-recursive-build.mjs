/** @file Qualify both original CPAN distributions on all four interpreters and both installation modes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {perlRecursiveCallableDocumentation} from "../../tests/helpers/perl-recursive-callable-docs.mjs";
import {perlRecursiveAcyclicConsumer} from "../../tests/helpers/perl-recursive-callable-consumers.mjs";
import {assertPerlRecursiveFaults} from "../../tests/helpers/perl-recursive-callable-faults.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkProofPerlTrace,perlProofArchive} from "./candidate-perl-proof-install-check.mjs";
import {portableRecursiveContract} from "./candidate-portable-recursive.mjs";
export const perlRecursiveTitle="original recursive CPAN archives preserve callbacks and closures after producer removal";
const fx="tests/fixtures/structured-callable-consumers/",routes=["ordinary-source","reviewed-ir"],hash=v=>sha256(canonicalJson(v));
/**
 * Locate the recursive values exposed to Perl.
 *
 * @param ir - Public binding IR for this author route.
 * @param source - Original source or archive input.
 */
export function perlRecursiveSites(ir,source)
{
	const contract=portableRecursiveContract(ir);
	for(const s of ["tree_text($_[0]) eq $expected","tree_text($out) eq $expected","tree_text($tree) eq $expected","LeanBridge::Recursive::call_nested_alias($payload, $nested)","LeanBridge::Recursive::call_nested_plain($payload, $plain)"])assert.ok(source.includes(s),s);
	return {contract,source: sha256(source)};
}
/**
 * Check the recursive result for a single interpreter configuration.
 *
 * @param r - Installation evidence for the selected release.
 * @param configuration - Interpreter and ABI configuration.
 */
export function checkPerlRecursiveOutcome(r,configuration)
{
	assert.equal(r.perl,"v"+configuration.split("-")[0]);assert.equal(r.threaded,configuration.endsWith("-threaded"));
	assert.equal(r.checks,r.threaded?206:204);assert.equal(r.identities,0);
	const a=r.acyclic;assert.deepEqual([a.wordBits,a.hostVersion,a.checks,a.calls,a.rejected],[64,r.perl.slice(1),64983,1686,325]);
	assert.deepEqual(a.shapes.map(x=>x.shape),["array","list","option","result","tuple","record","variant","alias"]);
	assert.deepEqual(r.lifetimes,{capacity: 4096,childFinalizationIsolated: true,finalized: true,identities: 0,overflowRejected: true,replacementUsable: true,staleRejected: true});
	const p=r.probes;assertPerlRecursiveFaults(p.faults);
	assert.deepEqual(p.ownership,{ownershipChecks: 9,checkedBeforeDecode: true});assert.deepEqual(p.poison,{malformedOutputRejected: true,clears: 1,retired: 1,remainingOwners: 0});
	for(const k of ["installedRuntime","isolatedXsCopy","compilerFreeExecution"])assert.equal(p[k],true,k);
	assert.deepEqual(p.counterfactuals.map(c=>[c.mode,c.rejected,c.exitCode]),[["reply-scope",true,255],["retirement",true,255]]);
	for(const [i,marker] of ["8 Callback owners released before native copying: array,list,result,tuple,record,variant,alias,recursive","Retired runtime reentered"].entries())
	{
		assert.equal(p.counterfactuals[i].marker,marker);assert.ok(p.counterfactuals[i].stderr.includes(marker));
	}
	return {checks: r.checks,acyclic: a.checks,rejected: a.rejected,faults: p.faults.failures,ownership: p.ownership.ownershipChecks,capacity: r.lifetimes.capacity};
}
/**
 * Verify the published recursive CPAN package and its inputs.
 *
 * @param folder - Working directory for the trial.
 * @param suite - Selected application or signature suite.
 * @param shared - Inputs shared by the suite's package builds.
 */
export async function checkPerlRecursiveBuild(folder,suite,shared)
{
	assert.equal(suite,"perl-recursive-callables");checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),perlRecursiveTitle);
	const report=JSON.parse(await readFile(join(folder,"report.json"))),{reports}=report;
	assert.deepEqual([report.schemaVersion,reports.length],[1,16]);
	const ordered=routes.flatMap(path=>perlProofConfigs.flatMap(c=>perlProofModes.map(m=>path+"/"+c+"/"+m)));
	assert.deepEqual(reports.map(r=>r.path+"/"+r.perl.slice(1)+"-"+(r.threaded?"threaded":"unthreaded")+"/"+r.mode),ordered);
	const docs=await perlRecursiveCallableDocumentation(),source=await readFile(fx+"perl-recursive.pl","utf8"),life=await readFile(fx+"perl-recursive-lifetimes.pl"),acyclic=await perlRecursiveAcyclicConsumer();
	const rows=[];
	for(const path of routes)
	{
		const dir=join(folder,path),from=join(shared??folder,path),root=join(from,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"handoff/package-set-receipt.json"),artifactRoot: root});
		const bytes=await readFile(join(dir,"model.json")),model=JSON.parse(bytes),ir=model.bindingIr,tree=receipt.source.treeSha256;
		assert.equal(bytes.toString(),canonicalJson(model));assert.equal(tree,model.sourceIdentity.sourceTreeSha256);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),path==="reviewed-ir");
		const {packages: ps}=receipt;assert.deepEqual(ps.map(p=>p.role).sort(),["component","runtime"]);assert.equal(ps.find(p=>p.role==="component").name,"LeanBridge-Recursive");
		const archives=Object.fromEntries(ps.map(p=>[p.artifacts[0].path,p.artifacts[0].sha256])),packages={},manifests={};
		for(const p of ps)
		{
			const {manifest}=await perlProofArchive(from,p,{archives,modelSha256: sha256(bytes),bindingIrFileSha256: hash(ir)},"LeanBridge::Recursive",files=>{
				if(p.role==="component")
{assert.deepEqual(files.get("model.json"),bytes);assert.deepEqual(JSON.parse(files.get("binding-ir.json")),ir);}
			});
			packages[p.role]={name: p.name,version: p.version,archive: p.artifacts[0],manifest: hash(manifest),runtime: p.runtimeIdentity};manifests[p.role]=manifest;
		}
		assert.deepEqual(ps.find(p=>p.role==="component").requires,[{ecosystem: "cpan",name: packages.runtime.name,version: packages.runtime.version}]);
		assert.equal(packages.component.runtime,packages.runtime.runtime);
		const sites=perlRecursiveSites(ir,source),installs=[];
		for(const r of reports.filter(v=>v.path===path))
		{
			const configuration=r.perl.slice(1)+"-"+(r.threaded?"threaded":"unthreaded"),mode=r.mode;
			const b=await readFile(join(folder,"installs",path,configuration,mode+".json")),w=JSON.parse(b);assert.equal(b.toString(),canonicalJson(w));assert.deepEqual([w.configuration,w.mode,w.interpreter.configuration],[configuration,mode,configuration]);
			assertCheckedRecordPerlIdentity(configuration,w.interpreter.identity);assert.equal(w.interpreter.executableSha256,r.perlSha256);
			assert.deepEqual([r.exports,r.signatures,r.profile,r.sourceTreeSha256,r.modelSha256,r.receiptSha256,r.bindingIrSha256],[33,18,"perl",tree,sha256(bytes),result.receiptSha256,model.bindingIrSha256]);
			assert.deepEqual(r.packages,ps);assert.deepEqual([r.sourceSha256,r.acyclicSourceSha256,r.lifetimeSourceSha256],[sites.source,sha256(acyclic),sha256(life)]);
			assert.deepEqual(r.documentation,{authorSha256: sha256(docs.author),configurationSha256: sha256(docs.configuration),consumerSha256: sha256(docs.consumer),compiled: true,executed: true});
			for(const k of ["producerRemoved","handoffRemoved","relocated","compilerFreeExecution","repeated","installedFilesUnchanged"])assert.equal(r[k],true,k);
			assert.equal(r.probes.originalXsSha256,manifests.component.files[manifests.component.xs]);
			for(const role of ["component","runtime"])
			{
				const t=w.roles[role];assert.equal(t.archive,packages[role].archive.sha256);assert.equal(t.originalSha256,r.installedFiles[t.receiptFile].sha256);
				assert.deepEqual(t.installation.abi,r.acyclic.abi);checkProofPerlTrace({manifest: manifests[role],installation: t.installation,trace: t.trace,files: r.installedFiles,identity: w.interpreter.identity,mode});
			}
			for(const [file,h] of Object.entries(r.acyclic.nativeLibraries))assert.equal(r.installedFiles[file].sha256,h);assert.equal(Object.keys(r.acyclic.nativeLibraries).length,5);
			// A fresh XS compilation may record its build directory. Authenticate its actual output above in each pass; compare archive identities and observable behavior here.
			installs.push({configuration,mode,interpreter: r.perlSha256,abi: r.acyclic.abiKey,outcome: checkPerlRecursiveOutcome(r,configuration)});
		}
		rows.push({path,packages,tree,model: sha256(bytes),receipt: result.receiptSha256,binding: model.bindingIrSha256,sites,documentation: reports.find(r=>r.path===path).documentation,installs});
	}
	return rows;
}
