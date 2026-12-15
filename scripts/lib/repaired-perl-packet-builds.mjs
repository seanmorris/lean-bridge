/** @file Keep the runtime and component separate, and bind both to the compiler invocation and installed callers. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlFinArchives} from "./candidate-perl-direct-fin.mjs";
import {perlPacketPins} from "./candidate-perl-packet-fields.mjs";
import {packetReceiptHash,perlPacketReceiptKeys} from "./candidate-perl-packet-receipt.mjs";
import {checkPacketTrial} from "./candidate-perl-packet-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Read the earlier Perl Packet builds.
 */
export async function earlierPerlPackets()
{
	const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/perl-packet-fields.json",import.meta.url));assert.equal(sha256(b),packetReceiptHash);
	const r=JSON.parse(b);assert.equal(perlPacketReceiptKeys(r).length,10);return r;
}
/**
 * Identify the original Perl Packet sources.
 *
 * @param ref - Reference evidence for the original release.
 */
export function repairedPacketSources(ref)
{
	const p="tests/helpers/copied-fixture-install.mjs";assert.equal(ref[p],"d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5");
	return {...ref,[p]: "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707"
		, "tests/helpers/pkg-config-arguments.mjs": "ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0"};
}
/**
 * Receipt order follows distribution names: LeanBridge-Runtime sorts ahead of LeanBridge-Variants.
 *
 * @param packages - Packages supplied to the installed application.
 */
export function checkPacketPackageGraph(packages)
{
	assert.deepEqual(packages.map(p=>p.role).sort(),["component","runtime"]);
	const component=packages.find(p=>p.role==="component"),runtime=packages.find(p=>p.role==="runtime");
	assert.deepEqual([component.requires,runtime.requires],[[{ecosystem: "cpan",name: runtime.name,version: runtime.version}],[]]);
}
/**
 * Capture the Perl Packet build with its source and model identities.
 *
 * @param options - Build options for the selected project.
 * @param built - Output from the completed package build.
 * @param product - Immutable product revision under test.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param modelBytes - Original serialized binding model.
 * @param tree - Expected source tree digest.
 */
export async function capturePacketBuild(options,built,product,route,pass,modelBytes,tree)
{
	assert.equal(product,workshopPackageProduct);const {projectRoot,outputRoot,targets,cache}=options,model=JSON.parse(modelBytes);
	assert.deepEqual([built.project,built.output,built.targets,targets,cache],[await realpath(projectRoot),await realpath(outputRoot),["cpan"],["cpan"],{policy: "off",directory: null}]);
	assert.deepEqual([built.profile,built.bindingIrSha256,model.sourceIdentity.sourceTreeSha256,built.backend],["native-library-v1",model.bindingIrSha256,tree,"perl"]);
	const raw=await readFile(join(outputRoot,"package-set-receipt.json")),r=JSON.parse(raw),archives=perlFinArchives(r.packages);
	assert.deepEqual(r.profiles,[{id: built.profile,bindingIrSha256: built.bindingIrSha256,runtimeIdentity: built.nativeRuntimeIdentity}]);
	const cfg=await readFile(join(projectRoot,"lean-bridge.exports.json"));assert.equal(built.configurationSha256,hash(JSON.parse(cfg)));
	assert.equal(r.source.treeSha256,tree);assert.equal(built.packages.length,2);
	for(const p of r.packages)
	{
		const a=archives[p.role],found=built.packages.filter(x=>"archives/"+x.archive===a.path);assert.equal(found.length,1);
		assert.deepEqual([found[0].ecosystem,found[0].compilerAccess,found[0].sha256,found[0].runtimeIdentity],["cpan",false,a.sha256,built.runtimeIdentity]);
		assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");assert.equal(p.runtimeIdentity,built.nativeRuntimeIdentity);
	}
	checkPacketPackageGraph(r.packages);
	return {
		product
		, pass
		, route
		, targets
		, cache
		, author: sha256(built.project)
		, output: sha256(built.output)
		, tree
		, model: sha256(modelBytes)
		, binding: built.bindingIrSha256
		, config: sha256(cfg)
		, review: model.sourceIdentity.reviewedBindingIr?.sourceSha256??null
		, nativeRuntime: built.nativeRuntimeIdentity
		, perlRuntime: built.runtimeIdentity
		, receipt: sha256(raw),archives};
}
/**
 * Compare both repaired Packet trials against the retained author inputs.
 *
 * @param suite - Selected application or signature suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param ref - Reference evidence for the original release.
 * @param group - Package group under review.
 * @param trials - Completed producer trials for this release.
 * @param inputs - Pinned source files and tool inputs.
 * @param cfg - Export configuration for this package.
 * @param seen - Previously encountered identities used to reject reuse.
 * @param verifier - Revision of the independent verifier.
 */
export function checkRepairedPacketPair(suite,route,ref,group,trials,inputs,cfg,seen,verifier)
{
	assert.deepEqual(group,{candidate: workshopPackageProduct,route,verifier,sources: repairedPacketSources(ref.group.sources),bounds: ref.group.bounds,tools: group.tools,trials: group.trials});
	assert.deepEqual(group.sources,inputs.sources);assert.equal(group.trials.length,2);assert.equal(trials.length,2);
	const {release}=ref;const captures=[];
	for(const [i,pass] of ["first","second"].entries())
	{
		const t=trials[i],c=t.capture;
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
			, config: hash(cfg)
			, review: route==="reviewed-ir"?perlPacketPins[suite].review:null
			, nativeRuntime: ref.packages.runtime.runtime
			, perlRuntime: ref.packages.runtime.bindingRuntime
			, receipt: release.receipt
			, archives: release.archives});
		for(const root of [c.author,c.output])
		{hex(root);assert.ok(!seen.has(root),"reused packet author/build directory");seen.add(root);}
		const actual=checkPacketTrial(suite,t,route,pass,release,{...ref.packages,interpreters: group.tools.executables},inputs);
		assert.deepEqual(actual,group.trials[i]);assert.equal(actual.semantic,ref.group.trials[i].semantic);
		captures.push(c);
	}return captures;
}
