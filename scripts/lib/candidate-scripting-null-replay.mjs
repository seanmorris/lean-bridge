/** @file Reconcile the full scripting host matrix with the archive bytes and installer traces from the original job. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {corpusCandidate,successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkNamedNullInstall} from "./successor-scripting-null-install.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {perlProofArchive,qualifyPerlTracePair} from "./candidate-perl-proof-install-check.mjs";
import {scriptingNullLanguageArchive} from "./candidate-scripting-null-archives.mjs";
import {scriptingNullAuthor,scriptingTargets} from "./candidate-scripting-null-author.mjs";
import {checkScriptingNullOutput} from "./candidate-scripting-null-clients.mjs";

export const scriptingOrigin={verifier: "16494a6caf34758883838de71119d571500620ad",run: 48151408331,job: 147779211512};
export const scriptingNullProducer="e1bbf3be1fb6c8247dc9ee3acd2e20d2375fc1bf";
export const repairedScriptingNullProducer="7b920ae059dc7b30808c18024d4eb7d35ad84c58";
const digest=o=>sha256(canonicalJson(o)),json=async p=>{const b=await readFile(p),o=JSON.parse(b);assert.equal(b.toString(),canonicalJson(o));return o;};
const hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
/**
 * Recheck both language runtime reports and tie normalized loaded paths to public files in the actual archive.
 *
 * @param p - Python or Ruby.
 * @param v - One authenticated consumer result.
 * @param pkg - Verified inner archive details.
 * @param caller - Original downstream source digest.
 * @param version - Pinned public version.
 */
export function checkScriptingLanguageReceipt(p,v,pkg,caller,version)
{
	assert.equal(v.archive,pkg.archive);assert.equal(v.caller,caller);assert.deepEqual(v.first,v.relocated);
	const o=v.first,root="/replayed-install",full={...o,api: root+"/"+o.api};if(p==="ruby") full.gem_root=root+"/"+o.gem_root;
	assert.deepEqual(checkScriptingNullOutput(p,{stdout: JSON.stringify(full),stderr: ""},root,version),o);
	assert.ok(p==="python" || p==="ruby");const site="venv/lib/python"+version.split(".").slice(0,2).join(".")+"/site-packages/";
	if(p==="python") assert.ok(o.api.startsWith(site));else assert.equal(o.gem_root,"gems/gems/host-null-demo-api-1.0.0-x86_64-linux");
	const path=p==="python"?o.api.slice(site.length):o.api.slice(o.gem_root.length+1);assert.ok(Object.hasOwn(pkg.sources,path),path);
	hash(v.interpreter);assert.equal(v.closure.interpreterSha256,v.interpreter);hash(v.closure.environmentSha256);
	if(p==="python")
	{assert.equal(v.closure.python,version);hash(v.closure.baselineSha256);}
	else
	{assert.equal(v.closure.receiptSha256,pkg.inner);assert.equal(v.closure.packageFileSetSha256,pkg.fileSet);hash(v.closure.gemspecSha256);}
}
/**
 * Reject a cross-route handoff, mismatched public caller, missing ABI, XS-only masquerading as prebuilt, or an incomplete repeat build.
 *
 * @param opts - Authenticated original ZIP and pinned source.
 * @param opts.root - One unpacked route.
 * @param opts.route - Selected author.
 * @param opts.cwd - Exact candidate checkout.
 * @param opts.blob - Exact candidate source reader.
 * @param opts.events - Timestamp-stripped producer events.
 * @param [opts.successor] - Require the fixed successor and all three stock resolution paths.
 * @param [opts.repair] - Require the repaired product and the four independent build paths in this route.
 */
export async function replayScriptingNullRoute({root,route,cwd,blob,events,successor=false,repair=false})
{
	const c=await json(join(root,"comparison.json")),{load,inputs,review,reviewSha,callers,semantic,configure}=await scriptingNullAuthor(cwd,blob);
	const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	const expectedEvent=s=>assert.deepEqual(events.filter(e=>e===s),[s]);
	expectedEvent(route+" verified scripting HostNull "+digest(c));
	assert.ok(!repair||successor);
	assert.deepEqual([c.schemaVersion,c.route,c.verifier,c.candidate,c.inputs,c.reviewSha],[1,route,repair?repairedScriptingNullProducer:successor?scriptingNullProducer:scriptingOrigin.verifier,repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate,inputs,reviewSha]);
	if(repair)
	{
		assert.deepEqual(c.roots.map(r=>r.pass),["first","second"]);
		const lines=c.roots.map(r=>route+" "+r.pass+" independent scripting build "+digest(r));
		assert.deepEqual(events.filter(e=>e.startsWith(route+" ")&&e.includes(" independent scripting build ")),lines);
	}
	const scratch=await mkdtemp(join(tmpdir(),"lb-scripting-null-source-"));let project;
	try
	{project=await configure(join(scratch,"project"),route);}
	finally
	{await rm(scratch,{recursive: true});}
	const model=await json(join(root,"model.json")),binding=hashBindingIr(model.bindingIr),runtimeTargets=Object.keys(scriptingTargets);
	assert.deepEqual(await json(join(root,"lean-bridge.exports.json")),project.cfg);
	const files=["comparison.json","model.json","lean-bridge.exports.json"];
	if(route==="reviewed")
	{files.push("reviewed.binding-ir.json");assert.deepEqual(await json(join(root,"reviewed.binding-ir.json")),review);}
	assert.equal(model.sourceIdentity.sourceTreeSha256,project.tree);assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,route==="reviewed"?canonicalJson(review):null);
	assert.equal(semantic(review),semantic(model.bindingIr));assert.equal(binding,model.bindingIrSha256);
	const handoff=join(root,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.deepEqual([...new Set(receipt.packages.map(p=>p.target))].sort(),runtimeTargets.sort());assert.equal(result.archives,4);
	const archives=receipt.packages.flatMap(p=>p.artifacts),b={tree: project.tree,model: digest(model),binding,semantic: semantic(review),receipt: result.receiptSha256,artifacts: archives};
	assert.equal(receipt.source.treeSha256,project.tree);assert.deepEqual(c.builds,[b,b]);
	for(const pass of ["first","second"]) expectedEvent(route+" "+pass+" verified scripting nullable archives "+b.receipt);
	const [release]=receipt.profiles;assert.deepEqual(receipt.profiles,[{id: "native-library-v1",bindingIrSha256: binding,runtimeIdentity: release.runtimeIdentity}]);
	files.push(...["package-set-receipt.json","package-set-receipt.json.sha256",...archives.map(a=>a.path)].map(n=>"handoff/"+n));
	const packages={},cpan={};assert.deepEqual(receipt.packages.map(p=>p.target+":"+p.role).sort(),["cpan:component","cpan:runtime","pypi:component","rubygems:component"]);
	for(const pkg of receipt.packages)
	{
		assert.equal(pkg.runtimeIdentity,release.runtimeIdentity);
		if(pkg.target!=="cpan")
		{const result=await scriptingNullLanguageArchive(handoff,pkg,{...b,runtime: release.runtimeIdentity});packages[result.host]=result;continue;}
		const build={archives: Object.fromEntries(archives.map(a=>[a.path,a.sha256])),modelSha256: b.model,bindingIrFileSha256: digest(model.bindingIr)};
		const opened=await perlProofArchive(root,pkg,build,"LeanBridge::HostNullDemo");cpan[pkg.role]=opened;
	}
	const runtime=receipt.packages.find(p=>p.target==="cpan" && p.role==="runtime"),component=receipt.packages.find(p=>p.target==="cpan" && p.role==="component");
	assert.deepEqual([runtime.runtimeDelivery,runtime.requires,component.runtimeDelivery,component.requires],["provided",[],"dependency",[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]]);
	assert.equal(cpan.runtime.manifest.runtimeIdentity,cpan.component.manifest.runtimeIdentity);
	assert.deepEqual(c.tools.python,["3.11.18","3.12.16"]);assert.equal(c.runs.python.length,2);assert.match(c.tools.ruby,/^ruby 3\.3\.12 /u);
	assert.equal(new Set(c.runs.python.map(x=>x.interpreter)).size,2);for(const [i,v] of c.runs.python.entries()) checkScriptingLanguageReceipt("python",v,packages.python,sha256(callers.python),c.tools.python[i]);
	checkScriptingLanguageReceipt("ruby",c.runs.ruby,packages.ruby,sha256(callers.ruby),c.tools.ruby);
	const resolver={packages: receipt.packages.filter(p=>p.target==="cpan"),reports: {},tools: events.filter(e=>/^[0-9a-f]{64} {2}\/usr\/(?:bin\/cpanm|share\/perl5\/App\/cpanminus\/script\.pm)$/u.test(e))};
	if(successor)
	{
		for(const [i,v] of c.runs.python.entries())
		{
			checkNamedNullInstall("python",v.resolution,v.archive);assert.equal(v.resolution.report.environment.python_full_version,c.tools.python[i]);
		}
		checkNamedNullInstall("ruby",c.runs.ruby.resolution,c.runs.ruby.archive);assert.equal(resolver.tools.length,2);
	}
	assert.deepEqual(c.tools.perl.map(t=>t.configuration),perlProofConfigs);assert.equal(new Set(c.tools.perl.map(t=>t.executableSha256)).size,4);
	let index=0;for(const [i,configuration] of perlProofConfigs.entries()) for(const mode of perlProofModes)
	{
		const key="installs/"+configuration+"/"+mode,dir=join(root,key),{row,abis}=await qualifyPerlTracePair({dir,configuration,mode,caller: sha256(callers.perl),packages: cpan});
		assert.deepEqual(c.runs.perl[index++],row);assert.deepEqual(row.interpreter,c.tools.perl[i]);assertCheckedRecordPerlIdentity(configuration,row.interpreter.identity);
		assert.deepEqual(abis,[row.abi,row.abi]);assert.deepEqual(row.relocated,row.first);const o=row.first;
		assert.deepEqual(checkScriptingNullOutput("perl",{stdout: JSON.stringify({...o,api: "/replayed/"+o.api}),stderr: ""},"/replayed","v"+row.interpreter.identity.version),o);
		expectedEvent(route+" "+configuration+" "+mode+" installed and relocated "+digest(row));
		if(successor)
		{
			const proof=await json(join(dir,"component-only.json"));assert.equal(digest(proof),row.resolution);
			checkCpanResolution(proof,resolver.packages,"LeanBridge::HostNullDemo",resolver.tools);
			resolver.reports[row.resolution]=proof;files.push(key+"/component-only.json");
		}
		files.push(...["report","installed-files","runtime-trace","runtime-install","component-trace","component-install"].map(n=>key+"/"+n+".json"));
	}
	assert.equal(c.runs.perl.length,index);assert.deepEqual(await nativeArtifactPaths(root),files.sort());
	packages.perl=Object.fromEntries(Object.entries(cpan).map(([role,{archive,manifest}])=>[role,{archive,manifest: digest(manifest),module: manifest.module,variants: manifest.prebuilt.map(v=>v.abi)}]));
	return {route,comparison: digest(c),inputs,builds: c.builds,runtime: release.runtimeIdentity,reviewSha,packages,tools: c.tools,runs: c.runs,...successor?{resolver}:{},...repair?{roots: c.roots}:{}};
}
