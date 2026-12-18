/** @file Bind each managed Dials iterator build to its actual compiler result and package handoff. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const hash = x=>sha256(canonicalJson(x));
const reviewHash = "d033d80af9149e237ea5101b533977acf79cd3c86643d821f8753968ccdc8af1";
const runner = "tests/helpers/native-effect-consumers.mjs";
const profiles={nuget: "native-dotnet-io-v1",maven: "native-jvm-io-v1"};
export const managedDialsReviewTrees={
	nuget: "3da64ffcb0cb41fa74a1cc84099ac47c52f1bef7151d0688fc24ebd77fcb032e"
	, maven: "f9b45f839241dad5792fe6c4113f292032fd3c77c6536a5601350548ef7ebc5a"
};

/**
 * Pin the single input change (C/C++ install paths); every caller and Lean source keeps its control hash.
 *
 * @param sources - Files actually read from the pinned repaired checkout.
 * @param control - Aggregate digest from the original producer.
 */
export function assertRepairedDialsSources(sources,control)
{
	assert.equal(sources[runner],"3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285");
	assert.equal(hash({...sources,[runner]: "7a2b3469f976d29de40b044f48317576d5553e331f2b2b1d87d294a6c1801651"}),control);
}

/** Load the independent managed Dials review rather than deriving it from an ordinary build in this run. */
export async function repairedManagedDialsReview()
{
	const raw=await readFile(new URL("../../tests/fixtures/candidate-perl-immediate/Dials.binding-ir.json",import.meta.url));
	assert.equal(sha256(raw),reviewHash);
	return JSON.parse(raw);
}

/**
 * Authenticate the native IO compiler's actual return and on-disk manifest before deleting its directories.
 *
 * @param args - Compiler invocation, return, handoff and evidence read before installing.
 */
export async function recordManagedDialsCompiler(args)
{
	const {options,built,route,pass,tree,receipt,receiptSha256,ir,ev,cfg,roots}=args;
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot);
	assert.deepEqual(options.cache,{policy: "off",directory: null});
	const {target}=args;assert.ok(Object.hasOwn(profiles,target));assert.deepEqual(options.targets,[target]);
	assert.deepEqual([built.project,built.output,built.targets],[author,output,options.targets]);
	assert.ok(["ordinary-source","reviewed-ir"].includes(route)&&["first","second"].includes(pass));
	const raw=await readFile(join(output,"native-release.json"));
	const manifest=JSON.parse(raw),binding=hashBindingIr(ir);
	const review=route==="reviewed-ir"?reviewHash:null;
	assert.deepEqual(built,{...manifest,project: author,output,targets: [target]});
	assert.deepEqual(manifest,{
		schemaVersion: 1
		, profile: profiles[target]
		, component: ir.component
		, packages: receipt.packages
		, configurationSha256: hash(cfg)
		, nativeRuntimeIdentity: receipt.packages[0].runtimeIdentity
		, bindingIrSha256: binding
		, ...review?{reviewedBindingIrSha256: binding}:{}
	});
	assert.equal(sha256(await readFile(join(author,"lean-bridge.exports.json"))),hash(cfg));
	assert.equal(sha256(await readFile(join(output,"package-set-receipt.json"))),receiptSha256);
	assert.equal(hash(receipt),receiptSha256);
	assert.deepEqual(receipt.profiles,[{id: manifest.profile,bindingIrSha256: binding,runtimeIdentity: manifest.nativeRuntimeIdentity}]);
	assert.deepEqual([receipt.source.treeSha256,ev.sourceTreeSha256,ev.reviewedSourceSha256,hash(ir)],[tree,tree,review,reviewHash]);
	if(review)assert.equal(sha256(await readFile(join(author,"dials.binding-ir.json"))),review);
	for(const path of [author,output])
	{
		const id=sha256(path);assert.ok(!roots.has(id),"reused compiler directory");roots.add(id);
	}
	return {
		product: workshopPackageProduct
		, route
		, pass
		, author: sha256(author)
		, output: sha256(output)
		, cache: options.cache
		, targets: options.targets
		, tree
		, review
		, config: hash(cfg)
		, manifest: sha256(raw)
		, binding
		, runtime: manifest.nativeRuntimeIdentity
		, receipt: receiptSha256
		, archives: receipt.packages[0].artifacts
	};
}

/**
 * Reconstruct the original compiler manifest from a separately opened package handoff,
 * its checked IR and the selected author's configuration. Reject overlapping build roots.
 *
 * @param capture - Producer's invocation record.
 * @param args - Independently read receipt, trial selection, configuration and already seen roots.
 */
export function checkManagedDialsCompiler(capture,args)
{
	const {receipt,ir,cfg,tree,pass,route,roots}=args;
	const {target}=args;assert.ok(Object.hasOwn(profiles,target));
	const binding=hashBindingIr(ir),[pkg]=receipt.packages,review=route==="reviewed-ir"?reviewHash:null;
	assert.equal(hash(ir),reviewHash);
	const manifest={
		schemaVersion: 1,profile: profiles[target],component: ir.component
		, packages: [pkg],configurationSha256: hash(cfg)
		, nativeRuntimeIdentity: pkg.runtimeIdentity
		, bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}
	};
	assert.deepEqual(capture,{
		product: workshopPackageProduct,route,pass,author: capture.author
		, output: capture.output,cache: {policy: "off",directory: null}
		, targets: [target],tree,review,config: hash(cfg)
		, manifest: hash(manifest),binding,runtime: pkg.runtimeIdentity
		, receipt: hash(receipt),archives: pkg.artifacts
	});
	for(const id of [capture.author,capture.output])
	{
		assert.match(id,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(id),"reused compiler directory");roots.add(id);
	}
}
