/** @file Verify original XS and POD, both archives, every ABI install trace and all relocated Fin observations. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPerlInstallBindings} from "./candidate-perl-install-bindings.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {portableFinReview} from "./candidate-direct-fin-portable.mjs";
import {assertTrialNames} from "./candidate-trial-handoff.mjs";
import {directFinContract,directFinRoutes,readDirectFinScript} from "./candidate-direct-fin.mjs";
import {replayDirectFinHostRoute} from "./candidate-direct-fin-host-replay.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {perlProofArchive,qualifyPerlTracePair} from "./candidate-perl-proof-install-check.mjs";
import {perlFinOriginal,perlFinBoundary,perlFinSettings,perlFinSources,repairedPerlFinSources,perlFinTrees,perlDirectFinObserved,perlFinArchives} from "./candidate-perl-direct-fin.mjs";

const hash=v=>sha256(canonicalJson(v)),digest=h=>assert.match(h,/^[0-9a-f]{64}$/u);
export const perlDirectVerifier="c4266cc2fb47b4c8b9abee6b86008838dea89db6";
export const perlDirectSpec={
	groups: directFinRoutes
	, verifier: perlDirectVerifier
	, workflow: "candidate-perl-direct-fin.yml"
	, tag: "ci/vo1224-perl-direct-fin/"
	, title: "Install both direct Fin CPAN distributions on all four Perl ABIs"
	, start: "clean Perl build and installed Fin callers"
	, finish: "Verified Perl Fin routes: "
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Check immutable inputs and install pinned Lean"
		, "Verify or build four version and threading combinations"
		, "Run both clean builds with prebuilt and XS-only consumers"
		, ...directFinRoutes.map(r=>"Retain "+r+" CPAN packages and all original installations")]
	, uploads: Object.fromEntries(directFinRoutes.map(r=>[r,["perl-direct-fin-"+r+"-"+corpusCandidate+"-",256]]))
};
/**
 * Check actual per-argument XS guards and their corresponding public POD sections for all seven exports.
 *
 * @param xs - Loaded native XS image.
 * @param pm - Generated Perl module.
 * @param model - Binding model emitted for this route.
 */
export function directFinPerlApi(xs,pm,model)
{
	assert.match(pm,/^package LeanBridge::NativeFin;/mu);assert.match(pm,/^=head1 BOUNDED INTEGERS$/mu);const surface={};
	for(const [decl,ref] of Object.entries(directFinContract))
	{
		const rows=model.exports.filter(x=>x.name===decl);assert.equal(rows.length,1);const e=rows[0],name=decl.split(".").at(-1).replace("succHuge","succ_huge");
		const sections=xs.split("\n"+name+"(...)\n");assert.equal(sections.length,2,name);const end=sections[1].indexOf("XSRETURN(1);");assert.ok(end>0,name);
		const code=sections[1].slice(0,end),dispatch=code.indexOf(e.symbol+"(");assert.ok(dispatch>=0,name);
		const bounds=ref.parameters.flatMap((v,i)=>v?[[i,v.bound]]:[]),guards=[...code.matchAll(/lean_cstr_to_nat\("(\d+)"\); int below = lean_nat_lt\(a(\d+), bound\)/gu)];
		assert.deepEqual(guards.map(m=>[Number(m[2]),m[1]]),bounds);
		for(const [i,b] of bounds)assert.ok(code.slice(0,dispatch).includes('"arg'+i+' is not below its Fin '+b+' bound"'),name);
		const terms=[...bounds.map(([i,b])=>"arg"+i+" < "+b),...ref.result?["result < "+ref.result.bound]:[]];
		assert.ok(pm.includes("=head2 "+name+"\n\nCalls C<"+decl+"> in the compiled Lean component.\n\nChecked Lean Fin bounds: "+terms.join("; ")+".\n"),name);
		surface[name]={bounds,result: ref.result?.bound??null};
	}
	return hash(surface);
}
/**
 * Read the original Perl Fin inputs.
 *
 * @param group - Package group under review.
 * @param blob - Read a pinned file from the producer revision.
 */
function inputs(group,blob)
{
	assert.equal(sha256(readDirectFinScript("perl",blob(corpusCandidate,"tests/perl-fin.test.mjs").toString(),perlFinOriginal)),perlFinOriginal);
	assert.equal(sha256(blob(perlDirectVerifier,"tests/fixtures/candidate-direct-fin/bounds.pl")),perlFinBoundary);
	assert.deepEqual(Object.keys(group.tools.executables).sort(),perlProofConfigs);Object.values(group.tools.executables).forEach(digest);
}
/**
 * Inspect the Perl Fin handoff and binding model.
 *
 * @param options - CPAN receipt and original Fin binding inputs.
 * @param options.root - Root directory for this isolated replay.
 * @param options.receipt - Authenticated package receipt.
 * @param options.modelBytes - Original serialized binding model.
 * @param options.release - Release identity from the producer.
 * @param options.group - Package group under review.
 */
async function open({root,receipt,modelBytes,release,group})
{
	const replayContext={},packages={},model=JSON.parse(modelBytes),archives=Object.fromEntries(receipt.packages.map(p=>[p.artifacts[0].path,p.artifacts[0].sha256]));
	for(const p of receipt.packages)
	{
		assert.equal(p.ecosystem,"cpan");assert.equal(p.target,"cpan");const component=p.role==="component",fact={};
		if(component)assert.deepEqual([p.name,p.version],["LeanBridge-NativeFin","1.000"]);
		const opened=await perlProofArchive(root,p,{archives,modelSha256: release.model,bindingIrFileSha256: hash(model.bindingIr)},"LeanBridge::NativeFin",(files,m)=>{
			if(!component)return;const pm=files.get("lib/LeanBridge/NativeFin.pm"),xs=files.get(m.xs);
			assert.deepEqual(files.get("model.json"),modelBytes);assert.deepEqual(JSON.parse(files.get("binding-ir.json")),model.bindingIr);
			fact.api=directFinPerlApi(xs.toString(),pm.toString(),model);fact.xs=sha256(xs);fact.module=sha256(pm);
		});
		const {manifest: m,archive}=opened;replayContext[p.role]=opened;
		packages[p.role]={...fact,archive,manifest: hash(m),fileSet: hash(m.files),runtime: p.runtimeIdentity,name: p.name,version: p.version,requires: p.requires,prebuilt: m.prebuilt.map(v=>({abi: v.abi,payload: m.files[v.path]}))};
	}
	assert.deepEqual(packages.component.requires,[{ecosystem: "cpan",name: packages.runtime.name,version: packages.runtime.version}]);assert.deepEqual(packages.runtime.requires,[]);
	assert.equal(packages.component.runtime,packages.runtime.runtime);packages.interpreters=group.tools.executables;
	return {packages,replayContext};
}
/**
 * Validate the Perl Fin trial against its release.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Release identity from the producer.
 * @param packages - Packages supplied to the installed application.
 */
export function perlDirectFinTrial(t,route,pass,release,packages)
{
	assert.deepEqual([t.route,t.pass,t.release,Object.keys(t.clients)],[route,pass,release,["perl"]]);const client=t.clients.perl;
	assert.deepEqual([client.component,client.runtime],[packages.component.archive,packages.runtime.archive]);
	const observed=perlDirectFinObserved("perl",client);
	checkPerlInstallBindings(client,packages,packages.interpreters);
	return {original: hash(t),semantic: hash({release,observations: {perl: observed}})};
}
/**
 * Compare retained Perl trial records with the installed client.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param dir - Working directory for the selected host.
 * @param opened - Verified package contents.
 * @param caller - Original Fin client for comparison with the installed runs.
 */
export async function checkPerlTrialRecords(t,dir,opened,caller)
{
	const records=join(dir,"records");await assertTrialNames(records,perlProofConfigs);
	for(const configuration of perlProofConfigs)
	{
		await assertTrialNames(join(records,configuration),perlProofModes);
		for(const mode of perlProofModes)
		{
			const d=join(records,configuration,mode);await assertTrialNames(d,["report","installed-files","component-trace","component-install","runtime-trace","runtime-install"].map(n=>n+".json"));
			const {row,abis}=await qualifyPerlTracePair({dir: d,configuration,mode,caller,packages: opened});
			assert.deepEqual(abis[0],abis[1]);assert.deepEqual(row,t.clients.perl.installs.find(x=>x.configuration===configuration&&x.mode===mode));
		}
	}
}
/**
 * Check the Perl trial and its installation evidence.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Release identity from the producer.
 * @param facts - Expected package metadata and hashes.
 * @param dir - Working directory for the selected host.
 * @param opened - Verified package contents.
 */
async function trial(t,route,pass,release,facts,dir,opened)
{
	const normalized=perlDirectFinTrial(t,route,pass,release,facts.packages);
	await checkPerlTrialRecords(t,dir,opened,perlFinOriginal);return normalized;
}
/**
 * Replay the installed Perl Fin route.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param origin - Verified producer and upload identities.
 * @param blob - Read a pinned file from the producer revision.
 * @param repair - Select the repaired product instead of the original control.
 */
export function replayPerlDirectRoute(root,route,origin,blob,repair=null)
{
	let bindingRuntime,nativeRuntime;
	return replayDirectFinHostRoute(root,route,origin,blob,{
		verifier: repair?.verifier??perlDirectVerifier
		, sources: repair?repairedPerlFinSources:perlFinSources
		, trees: perlFinTrees
		, settings: perlFinSettings
		, bounds: {perl: perlFinBoundary}
		, inputs
		, archives: perlFinArchives
		, trial
		, extraEntries: ["records"]
		, open: async args=>{
			const result=await open(args);
			if(repair)
			{
				bindingRuntime=result.replayContext.runtime.manifest.runtimeIdentity;nativeRuntime=result.packages.runtime.runtime;
				for(const role of ["component","runtime"])
				{const actual=result.replayContext[role].manifest.runtimeIdentity;assert.equal(actual,bindingRuntime);result.packages[role].bindingRuntime=actual;}
			}
			return result;
		},
		...repair?{product: workshopPackageProduct
			, checkCapture: (c,{route,pass,release})=>{
				assert.deepEqual(c,{
					product: workshopPackageProduct
					, pass
					, route
					, targets: ["cpan"]
					, cache: {policy: "off",directory: null}
					, author: c.author
					, output: c.output
					, tree: release.sourceTree
					, model: release.model
					, binding: release.binding
					, config: hash({schemaVersion: 1,modules: ["NativeFin"],targets: perlFinSettings})
					, review: route==="reviewed-ir"?portableFinReview:null
					, nativeRuntime
					, perlRuntime: bindingRuntime
					, receipt: release.receipt
					, archives: release.archives});
				for(const value of [c.author,c.output])
				{digest(value);assert.ok(!repair.roots.has(value));repair.roots.add(value);}
			}
		}:{}
	});
}
