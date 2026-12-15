/** @file Reopen each original CPAN distribution; compare installed code before normalizing XS build differences. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {perlFinArchives} from "./candidate-perl-direct-fin.mjs";
import {checkPerlTrialRecords} from "./candidate-perl-direct-fin-replay.mjs";
import {checkPerlInstallBindings} from "./candidate-perl-install-bindings.mjs";
import {verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
import {checkGeneratedPerlSources} from "./candidate-perl-signature-replay.mjs";
import {perlPacketPins,perlPacketSites,perlPacketSpec} from "./candidate-perl-packet-fields.mjs";
import {perlPacketClient} from "./candidate-perl-packet-clients.mjs";

const hash=v=>sha256(canonicalJson(v)),name="package-set-receipt.json",passes=["first","second"];
const routes=["ordinary-source","reviewed-ir"],suites=Object.keys(perlPacketPins),groups=suites.flatMap(s=>routes.map(r=>s+"-"+r));
export const packetOrigin={run: 48398134981,job: 148640114683};
export const packetSpec={
	verifier: "51648ae4887e4ad46bbdca16bf8944a89afa30de"
	, tag: "ci/vo1224-perl-packet-fields/"
	, workflow: "candidate-perl-packet-fields.yml"
	, title: "Install CPAN compound, alias and variant packet fields on all four Perl ABIs"
	, groups: routes
	, batches: Object.fromEntries(suites.map(s=>[s,{start: "clean CPAN "+s+" build and installed packet fields callers",finish: "Verified CPAN "+s+" packet fields routes: "}]))
	, uploads: Object.fromEntries(groups.map(g=>[g,["perl-packet-fields-"+g+"-"+corpusCandidate+"-",256]]))
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Check immutable inputs and install pinned Lean"
		, "Verify or build four version and threading combinations"
		, "Run both clean builds with prebuilt and XS-only consumers"
		, ...suites.flatMap(s=>routes.map(r=>"Retain "+s+" "+r+" handoffs and installations"))]};

/**
 * Verify the Packet modules loaded by the Perl process.
 *
 * @param suite - Selected application or signature suite.
 * @param result - Result from the installed client.
 * @param files - Files supplied to the downstream application.
 * @param moduleSha - Digest of the published Perl module.
 */
export function checkLoadedPacketFiles(suite,result,files,moduleSha)
{
	const arch=result.api.split("/")[0];assert.match(arch,/^[\w.-]+$/u);assert.ok(arch!=="."&&arch!=="..");
	const check=(path,digest)=>{
		assert.match(digest,/^[a-f0-9]{64}$/u);assert.ok(path.startsWith(arch+"/")&&!path.split("/").some(k=>["",".",".."].includes(k)));
		const f=files["lib/perl5/"+path];assert.ok(f&&Number.isSafeInteger(f.bytes)&&f.bytes>0,path);assert.equal(f.sha256,digest,path);
	};
	assert.equal(result.api,arch+"/LeanBridge/"+perlPacketSpec(suite).module+".pm");check(result.api,moduleSha);
	for(const [path,h] of Object.entries(result.native_libraries))check(path,h);
}
/**
 * Match one Packet trial to its interpreter and release.
 *
 * @param suite - Selected application or signature suite.
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Producer record for the selected release.
 * @param packages - Packages supplied to the installed application.
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkPacketTrial(suite,t,route,pass,release,packages,inputs)
{
	assert.deepEqual([t.route,t.pass,t.release,Object.keys(t.clients)],[route,pass,release,["perl"]]);const c=t.clients.perl;
	const observations={perl: perlPacketClient(suite,c,inputs)};checkPerlInstallBindings(c,packages,packages.interpreters);
	return {semantic: hash({release,observations}),original: hash(t)};
}
/**
 * Verify recorded Packet calls against the extracted package contents.
 *
 * @param suite - Selected application or signature suite.
 * @param t - Recorded trial or its toolchain metadata.
 * @param dir - Working directory for the selected host.
 * @param opened - Verified package contents.
 * @param inputs - Pinned source files and tool inputs.
 * @param packages - Packages supplied to the installed application.
 */
export async function checkPacketRecords(suite,t,dir,opened,inputs,packages)
{
	await checkPerlTrialRecords(t,dir,opened,sha256(inputs.client.perl));
	for(const row of t.clients.perl.installs)
	{
		const files=await readTrialJson(join(dir,"records",row.configuration,row.mode,"installed-files.json"));
		for(const obs of [row.cold,row.relocated])checkLoadedPacketFiles(suite,obs.result,files,packages.component.module);
	}
}
/**
 * Open the Packet release and verify its project and tool inputs.
 *
 * @param suite - Selected application or signature suite.
 * @param handoff - Release handoff for the downstream application.
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param inputs - Pinned source files and tool inputs.
 * @param tools - Recorded toolchain and executable identities.
 */
async function openHandoff(suite,handoff,dir,route,inputs,tools)
{
	return openOriginalPerlHandoff(handoff,dir,route,inputs,tools,perlPacketPins[suite],inputs.settings.cpan,m=>{
		const contract=perlPacketSites(suite,m.bindingIr);assert.deepEqual(contract,inputs.sites);return contract;
	});
}
/**
 * Reopen both exact CPAN archives and validate generated public code against the captured model.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param inputs - Pinned source files and tool inputs.
 * @param tools - Recorded toolchain and executable identities.
 * @param pins - Required producer and archive identities.
 * @param cp - Original CPAN release inputs.
 * @param checkContract - Verify the package-specific public contract.
 */
export async function openOriginalPerlHandoff(handoff,dir,route,inputs,tools,pins,cp,checkContract)
{
	const reviewed=route==="reviewed-ir",tree=pins.trees[route],raw=await readFile(join(dir,"model.json")),m=JSON.parse(raw);
	const contract=checkContract(m);assert.equal(reviewedContractDifference(inputs.review,m.bindingIr),null);
	assert.equal(m.moduleName,cp.module);assert.equal(m.bindingIrSha256,hashBindingIr(m.bindingIr));
	assert.equal(m.sourceIdentity.sourceTreeSha256,tree);assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),reviewed);
	if(reviewed)assert.deepEqual([m.sourceIdentity.reviewedBindingIr.source,m.sourceIdentity.reviewedBindingIr.sourceSha256],[canonicalJson(inputs.review),pins.review]);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)}),archives=perlFinArchives(receipt.packages);
	assert.equal(receipt.source.treeSha256,tree);await checkFinHandoffTree(handoff,[name,name+".sha256",archives.component.path,archives.runtime.path]);
	for(const f of [name,name+".sha256"])assert.deepEqual(await readFile(join(dir,f)),await readFile(join(handoff,f)));
	const release={sourceTree: tree,binding: m.bindingIrSha256,model: sha256(raw),receipt: result.receiptSha256,archives,contract};
	const runtime=receipt.packages.find(p=>p.role==="runtime"),packages={interpreters: tools.executables},opened={};assert.equal(runtime.name,"LeanBridge-Runtime");
	const {generatePerlBindingPackage}=await inputs.load("src/backends/perl/generate.mjs");
	for(const p of receipt.packages)
	{
		const component=p.role==="component",detail={};assert.deepEqual(p.requires,component?[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]:[]);
		if(component)assert.deepEqual([p.name,p.version],[cp.module.replaceAll("::","-"),cp.version]);
		const o=await verifiedPerlDistribution(handoff,p,cp.module,(files,manifest)=>{
			if(!component)return;const native=JSON.parse(files.get("native-component.json"));
			assert.deepEqual([native.sourceIdentity,native.bindingIrSha256,native.modelSha256],[m.sourceIdentity,release.binding,release.model]);
			assert.deepEqual(files.get("model.json"),raw);assert.deepEqual(JSON.parse(files.get("binding-ir.json")),m.bindingIr);
			checkGeneratedPerlSources(files,manifest,m,native,p.version,runtime.version,generatePerlBindingPackage);
			detail.xs=manifest.files[manifest.xs];detail.module=manifest.files["lib/"+cp.module.replaceAll("::","/")+".pm"];
			for(const h of Object.values(detail))assert.match(h,/^[a-f0-9]{64}$/u);
		});
		const x=o.manifest;assert.equal(x.runtimeVersion,runtime.version);opened[p.role]=o;
		packages[p.role]={...detail
			, archive: o.archive
			, manifest: hash(x)
			, files: hash(x.files)
			, runtime: p.runtimeIdentity
			, bindingRuntime: x.runtimeIdentity
			, requires: p.requires
			, name: p.name
			, version: p.version
			, prebuilt: x.prebuilt.map(v=>({abi: v.abi,payload: x.files[v.path]}))};
	}
	for(const k of ["runtime","bindingRuntime"])assert.equal(packages.component[k],packages.runtime[k]);
	return {receipt,opened,release,packages};
}
/**
 * Recover the original builds for the selected Packet suite.
 *
 * @param suite - Selected application or signature suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param root - Root directory for this isolated replay.
 * @param origin - Verified producer and upload identities.
 * @param inputs - Pinned source files and tool inputs.
 * @param config - Original author and consumer configuration.
 */
export async function openPacketOriginals(suite,route,root,origin,inputs,config)
{
	assert.ok(routes.includes(route));const reviewed=route==="reviewed-ir",group=await readTrialJson(join(root,"group.json"));
	assert.deepEqual(group,{candidate: corpusCandidate,verifier: packetSpec.verifier,route,sources: inputs.sources,bounds: {perl: sha256(inputs.bounds.perl)},tools: group.tools,trials: group.trials});
	await assertTrialNames(root,["group.json","handoff","second-handoff",...passes]);assert.equal(group.trials.length,2);
	const originals={};let first,second;
	for(const [i,pass] of passes.entries())
	{
		const dir=join(root,pass);await assertTrialNames(dir,[name,name+".sha256","model.json","lean-bridge.exports.json","trial.json","records",...reviewed?["api.binding-ir.json"]:[]]);
		assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),config);
		if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),inputs.review);
		const pack=await openHandoff(suite,join(root,i?"second-handoff":"handoff"),dir,route,inputs,group.tools);
		if(i)
		{assert.deepEqual(pack,first);second=pack;}else first=pack;
		const t=await readTrialJson(join(dir,"trial.json")),actual=checkPacketTrial(suite,t,route,pass,pack.release,pack.packages,inputs);
		await checkPacketRecords(suite,t,dir,pack.opened,inputs,pack.packages);
		assert.deepEqual(actual,group.trials[i]);assert.equal(actual.semantic,origin.builds[suite][route][i]);originals[pass]=t.clients.perl;
	}
	assert.equal(group.trials[0].semantic,group.trials[1].semantic);assert.notEqual(group.trials[0].original,group.trials[1].original);
	return {...second,group,originals};
}
