/** @file The npm observer must preserve all package inputs and keep field-only refinements out of direct coverage. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {checkStructuralNpmRoots,structuralNpmArgument,structuralNpmFixture} from "../../scripts/lib/repaired-structural-npm.mjs";
import {structuralSubtypeConfiguration,structuralSubtypeReview} from "./structural-subtype-installed-fixture.mjs";
test("a record field or unchecked Nat is not a direct positive subtype argument",()=>{
	const ir=structuralSubtypeReview();structuralNpmArgument(ir);
	for(const refinement of [null,{kind: "checked-record",fields: []},{kind: "subtype",constructor: null}])
{
		const bad=structuredClone(ir);bad.declarations.find(d=>d.name==="scalar").source.extensions["lean-lang.org/refinements"].parameters[0]=refinement;
		assert.throws(()=>structuralNpmArgument(bad));
}
});
test("only the selected fixture is intercepted; each pass preserves its actual packed bytes and cache-off roots",async t=>{
	const root=await mkdtemp(join(tmpdir(),"lb-npm-structural-test-"));t.after(()=>rm(root,{recursive: true}));
	for(const p of ["src/build","src/release","tests","ordinary","reviewed"])await mkdir(join(root,p),{recursive: true});
	const ir=canonicalJson(structuralSubtypeReview()),binding=hashBindingIr(JSON.parse(ir));
	const manifest=canonicalJson({bindingIrSemanticSha256: binding}),plan=canonicalJson({bindingIr: {semanticSha256: binding}});
	const pack='export async function buildComponentNpmPackages(o){return {output:o.outputRoot,report:{bindingIrSha256:"'+binding+'",componentBundleSha256:"'+sha256(manifest)+'",package:{archive:"component.tgz",sha256:"'+sha256("component")+'"},runtime:{archive:"runtime.tgz",sha256:"'+sha256("runtime")+'"}}};}';
	await writeFile(join(root,"src/release/component-npm-package.mjs"),pack);
	await writeFile(join(root,"src/build/canonical-build.mjs"),'import assert from "node:assert/strict";export async function buildCanonicalProject(o){assert.deepEqual(o.cache,{policy:"off",directory:null});assert.equal(o.environment.original,true);return {output:o.outputRoot,targets:o.targets,cache:o.cache,bundle:{path:"bundle",manifestSha256:"'+sha256(manifest)+'"},componentPlanSha256:"'+sha256(plan)+'"};}');
	const script=['import {buildCanonicalProject as build} from "../src/build/canonical-build.mjs";','import {buildComponentNpmPackages as pack} from "../src/release/component-npm-package.mjs";','const root=process.argv[2];','for(const i of [0,1]){const a=root+"/author-"+i;await build({projectRoot:a+"/project",outputRoot:a+"/release",targets:["npm"],environment:{original:true}});await pack({bundleRoot:a+"/release/bundle",outputRoot:a+"/npm"});}'].join("\n");
	await writeFile(join(root,structuralNpmFixture),script);const routes={};
	for(const route of ["ordinary","reviewed"])
{
		const path=join(root,route),dest=join(path,"retained");await mkdir(dest);
		for(const i of [0,1])
{
			const a=join(path,"author-"+i);for(const p of ["project","release/bundle/binding","release/bundle/locks","npm"])await mkdir(join(a,p),{recursive: true});
			await writeFile(join(a,"release/bundle/component-release-bundle.json"),manifest);await writeFile(join(a,"release/bundle/locks/component-build-plan.json"),plan);
			await writeFile(join(a,"project/lean-bridge.exports.json"),canonicalJson(structuralSubtypeConfiguration(route,["npm"])));
			await writeFile(join(a,"release/bundle/binding/binding-ir.json"),ir);
			for(const [name,val] of Object.entries({"component.tgz": "component","runtime.tgz": "runtime","component-package-receipt.json": "receipt","verify-component-package-receipt.mjs": "verifier"}))await writeFile(join(a,"npm",name),val);
}
		execFileSync(process.execPath,["--import",new URL("../../scripts/observe-npm-structural-build.mjs",import.meta.url).href,structuralNpmFixture,path],{cwd: root,env: {...process.env,LEAN_BRIDGE_STRUCTURAL_NPM_CAPTURES: dest}});
		routes[route]=[];for(const i of [0,1])
{
			const d=join(dest,"author-"+i);assert.equal(await readFile(join(d,"component.tgz"),"utf8"),"component");
			const c=JSON.parse(await readFile(join(d,"capture.json")));assert.equal(c.ir,sha256(ir));assert.equal(c.receipt,sha256("receipt"));routes[route].push(c);
}
}
	checkStructuralNpmRoots(routes);
	for(const change of [v=>{v.reviewed[0].author=v.ordinary[0].author;},v=>{v.reviewed[1].cache.policy="use";},v=>{v.ordinary[1].component=sha256("mismatch");}])
{
		const bad=structuredClone(routes);change(bad);assert.throws(()=>checkStructuralNpmRoots(bad));
}
});
