/** @file Capture the unmodified structural npm consumer's two exact releases before its cleanup. */
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {copyFile,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {basename,dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
const dest=process.env.LEAN_BRIDGE_STRUCTURAL_NPM_CAPTURES;assert.ok(dest);
const fixture="structural-subtype-npm-installed.test.mjs",captures=new Map();
observeOracleBuilds(process.cwd(),async(built,original,actual)=>{
	const {projectRoot,outputRoot,targets,cache}=actual;assert.deepEqual(actual,{...original,cache: {policy: "off",directory: null}});
	assert.deepEqual(targets,["npm"]);const owner=dirname(await realpath(projectRoot)),pass=basename(owner);
	assert.match(pass,/^author-[01]$/u);assert.equal(await realpath(outputRoot),join(owner,"release"));
	const bundle=await realpath(join(outputRoot,"bundle")),bytes=await readFile(join(bundle,"binding/binding-ir.json"));
	const manifest=JSON.parse(await readFile(join(bundle,"component-release-bundle.json"))),plan=await readFile(join(bundle,"locks/component-build-plan.json"));
	const binding=hashBindingIr(JSON.parse(bytes)),bundleSha=sha256(canonicalJson(manifest));
	assert.deepEqual([built.output,built.bundle.path,built.bundle.manifestSha256,built.componentPlanSha256,built.cache,built.targets],[outputRoot,"bundle",bundleSha,sha256(plan),cache,targets]);
	assert.deepEqual([manifest.bindingIrSemanticSha256,JSON.parse(plan).bindingIr.semanticSha256],[binding,binding]);assert.ok(!captures.has(bundle));
	captures.set(bundle,{pass,author: sha256(await realpath(projectRoot)),output: sha256(await realpath(outputRoot)),binding,bundleSha,plan: built.componentPlanSha256,ir: sha256(bytes),config: sha256(await readFile(join(projectRoot,"lean-bridge.exports.json"))),cache,targets});
},true,fixture);
const token="lean-bridge.vo1224.structural-npm-release",original=pathToFileURL(resolve("src/release/component-npm-package.mjs")).href;
globalThis[Symbol.for(token)]=async(options,release)=>{
	const key=await realpath(options.bundleRoot),state=captures.get(key);assert.ok(state);captures.delete(key);
	assert.equal(await realpath(release.output),join(dirname(dirname(key)),"npm"));
	const hand=join(dest,state.pass);await mkdir(hand);
	const {report}=release;const receipts=["component-package-receipt.json","verify-component-package-receipt.mjs"];
	assert.deepEqual([report.bindingIrSha256,report.componentBundleSha256],[state.binding,state.bundleSha]);
	for(const {archive,sha256: sum} of [report.package,report.runtime])
	{
		assert.match(archive,/^[\w.-]+\.tgz$/u);assert.equal(sha256(await readFile(join(release.output,archive))),sum);receipts.push(archive);
	}
	for(const name of receipts)await copyFile(join(release.output,name),join(hand,name));
	const receipt=sha256(await readFile(join(hand,receipts[0])));
	await writeFile(join(hand,"capture.json"),canonicalJson({...state,receipt,component: report.package.sha256,runtime: report.runtime.sha256}),{flag: "wx"});
};
const fixtureUrl=pathToFileURL(resolve("tests",fixture)).href;
const proxy="data:text/javascript,"+encodeURIComponent("import {buildComponentNpmPackages as pack} from "+JSON.stringify(original)+";export async function buildComponentNpmPackages(o){const r=await pack(o);await globalThis[Symbol.for("+JSON.stringify(token)+")](o,r);return r;}");
registerHooks({resolve: (specifier,context,next)=>context.parentURL===fixtureUrl&&specifier==="../src/release/component-npm-package.mjs"?{url: proxy,shortCircuit: true}:next(specifier,context)});
