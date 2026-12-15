/** @file Pin PHP's resource-free Dials review and authenticate actual synchronous IO compiler captures. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {dialsInputs,dialsSites,dialsRoutes} from "./candidate-dials.mjs";
import {assertRepairedDialsSources} from "./repaired-managed-dials-build.mjs";
import {phpDialsPackage} from "./candidate-php-immediate-install.mjs";
const hash=v=>sha256(canonicalJson(v));
export const phpDialsPins={
	sources: "99542fa65a46e93c9e67b8446aaccda573af5454d21fe2215ba687377d456376"
	, controlSources: "4737fe96d73b08ba5d8d8aa6362d2d529c9da7951948860bc66454fbeb241539"
	, review: "b26cf57c3b128a499fc8fa091faa4f62a968110882f133f861ad06e1609ca40e"
	, "ordinary-source": {
		tree: "c331316a8c5711ba79fa8f858e58a203bc3f458adb57bd40a01ee788e1b85ed4"
		, config: "76fbbae6949baa8caa784cb5bd704f255d094ee4f10f4c97caeb3741eac4039f"
		, snapshot: "67f6733b94a392eb49f0a9e765284e2b67b9947297b6f08d97ffa49825b08789"
		, receipt: "b3a812d5b1e2228c3342da25437954a3c4e2940ac5bb8714a6619f8728b94e28"
		, elaboration: "a5c11c2d00b656d79d4965aab1d66d37eed900fc33ee461ebd011153d0eae408"
		, archive: "cb20514d7c5355086ef2f6c3c8676c49b3ea2f497195f37b496aeff283ff94ae"}
	, "reviewed-ir": {
		tree: "a31a4c3bc9a9d694f600e7199b6b65e2c3e5b5fcd3474213b5d3eff714e549d5"
		, config: "9bb7e97b3c9dff53a7875511295da760fdf6e7eb8484c4ef8acf50138ad94323"
		, snapshot: "b7ebfc5c2891a499162121dc79fd529761dcc10c93db0c934eacf99b05698219"
		, receipt: "303165147d40b9cce817d5a7d05dbdf5f39ffc686ca1da5e6aea6979a8af2a1f"
		, elaboration: "5272de538728818772af27c42b5298b390c2a9fb588057ccf9d0dfa064facf7f"
		, archive: "16e034fb6e6f473d410529d478e0375b35a19636ff93d09edf0f0837efe97a6c"}
};
/**
 * Load the reviewed PHP contract from an authenticated historical upload, never from this run's ordinary compiler.
 *
 * @param cwd - Working directory of the source checkout.
 * @param revision - Git revision supplying the source files.
 */
export async function repairedPhpDialsInputs(cwd,revision=product)
{
	assert.ok([product,corpusCandidate].includes(revision));const inputs=await dialsInputs(cwd,"php-native",revision);
	if(revision===product)
	{assertRepairedDialsSources(inputs.sources,phpDialsPins.controlSources);assert.equal(hash(inputs.sources),phpDialsPins.sources);}
	else assert.equal(hash(inputs.sources),phpDialsPins.controlSources);
	const raw=await readFile(new URL("../../tests/fixtures/candidate-php-immediate/Dials.binding-ir.json",import.meta.url)),review=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(review));assert.equal(sha256(raw),phpDialsPins.review);dialsSites(review,"php-native");
	const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await inputs.load("src/build/lake-dependency-snapshot.mjs");
	return {...inputs,review

		, /**
		 * Stage the PHP Dials project and its Lake dependency snapshot.
		 *
		 * @param route - Ordinary source or reviewed binding route.
		 */
		async prepare(route){
			assert.ok(dialsRoutes.includes(route));const directory=await mkdtemp(join(tmpdir(),"lb-php-dials-source-")),projectRoot=join(directory,"source"),pin=phpDialsPins[route];
			try
			{
				const configuration=await inputs.configure(projectRoot,route,route==="reviewed-ir"?review:undefined);
				assert.equal(hash(configuration),pin.config);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);
				const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,pin.snapshot);
				return {directory,projectRoot,configuration,lakeSnapshot};
			}catch(e)
			{await rm(directory,{recursive: true});throw e;}}
	};
}
/**
 * Forward the real, verified source capture into the standalone native compiler.
 *
 * @param prepared - Prepared project and compiler inputs.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param outputRoot - Destination for this independent release.
 */
export function phpDialsBuildOptions(prepared,route,outputRoot)
{
	assert.ok(dialsRoutes.includes(route));assert.equal(prepared.lakeSnapshot?.sha256,phpDialsPins[route].snapshot);
	return {projectRoot: prepared.projectRoot,outputRoot,targets: ["php-native"],lakeSnapshot: prepared.lakeSnapshot,cache: {policy: "off",directory: null}};
}
/**
 * Reconstruct a compiler manifest against independently reopened IR, elaboration and the closed handoff.
 *
 * @param c - Recorded application or producer evidence.
 * @param d - Decoded manifest, configuration and package evidence.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkPhpDialsCapture(c,d,roots)
{
	const {route,pass}=c,pin=phpDialsPins[route];assert.ok(dialsRoutes.includes(route)&&["first","second"].includes(pass));
	const {configuration,manifest,receipt,ir,elaboration: ev}=d,{package: p}=phpDialsPackage(receipt.packages),binding=hashBindingIr(ir),review=route==="reviewed-ir"?phpDialsPins.review:null;
	assert.equal(hash(configuration),pin.config);assert.equal(hash(ir),phpDialsPins.review);dialsSites(ir,"php-native");
	assert.deepEqual([hash(receipt),hash(ev),p.artifacts[0].sha256],[pin.receipt,pin.elaboration,pin.archive]);
	assert.deepEqual(manifest,{schemaVersion: 1,profile: "native-php-io-v1",component: ir.component,packages: receipt.packages,configurationSha256: pin.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}});
	assert.deepEqual([receipt.source,receipt.component,receipt.profiles],[{treeSha256: pin.tree},ir.component,[{id: manifest.profile,bindingIrSha256: binding,runtimeIdentity: p.runtimeIdentity}]]);
	assert.deepEqual([ev.sourceTreeSha256,ev.configurationSha256,ev.reviewedSourceSha256,ev.lake.snapshotSha256,ev.lake.resolution.snapshotSha256],[pin.tree,pin.config,review,pin.snapshot,pin.snapshot]);
	assert.equal(hash(ev.lake.resolution),ev.lake.resolutionSha256);
	assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources],[true,[],[],[]]);
	assert.deepEqual(c,{product,route,pass,author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: ["php-native"],tree: pin.tree,snapshot: pin.snapshot,review,config: pin.config,manifest: hash(manifest),binding,receipt: pin.receipt,elaboration: pin.elaboration,archives: p.artifacts});
	for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused PHP Dials compiler root");roots.add(id);}
}
/**
 * Check the actual return and files while both compiler directories still exist.
 *
 * @param options - Inputs and settings for the selected operation.
 * @param built - Output from the completed package build.
 * @param data - Producer outputs for the selected route.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param roots - Previously seen build roots used to check isolation.
 */
export async function capturePhpDialsBuild(options,built,data,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),pin=phpDialsPins[route];
	assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["php-native"]);
	assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});
	for(const [path,value] of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"native-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"binding-ir.json"),data.ir],[join(output,"host-export-evidence.json"),data.elaboration]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));
	if(route==="reviewed-ir")assert.equal(sha256(await readFile(join(author,"dials.binding-ir.json"))),phpDialsPins.review);
	const capture={product,route,pass,author: sha256(author),output: sha256(output),cache: options.cache,targets: options.targets,tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed-ir"?phpDialsPins.review:null,config: hash(data.configuration),manifest: hash(data.manifest),binding: hashBindingIr(data.ir),receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: data.receipt.packages[0].artifacts};
	checkPhpDialsCapture(capture,data,roots);return capture;
}
