/** @file Reconstruct the exact candidate author directory; never infer a List or alias from a caller's name. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
/**
 * Check the container fixture against its original author inputs.
 *
 * @param fixture - Lean project under test.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param dir - Working directory for the selected host.
 * @param git - Read source material from the selected Git revision.
 * @param helper - Fixture helper used by the producer.
 * @param host - Downstream language or runtime profile.
 * @param product - Immutable product revision under test.
 */
export async function checkContainerAuthor(fixture,route,dir,git,helper,host="native",product=corpusCandidate)
{
	const alias=fixture==="aliases",variant=fixture==="variants",wasm=host==="php-wasm",php=host==="php-native"||wasm;assert.ok(["native","php-native","php-wasm"].includes(host));
	assert.ok(alias||(php?variant:fixture==="lists"));assert.ok(["ordinary-source","reviewed-ir"].includes(route));
	const name=alias?"Aliases":variant?"Variants":"Lists",base="tests/fixtures/onboarding/"+(alias?"native-aliases":variant?"native-variants":"npm-lists")+"/";
	const h=await helper(alias?"native-alias-fixture":variant?"php-variant-fixture":"list-fixture"),review=(alias?h.nativeAliasReviewedIr:variant?h.phpVariantReviewedIr:h.listReviewedIr)(),signatures=alias?h.nativeAliasSignatures:variant?h.phpVariantSignatures:h.listSignatures;
	const targets=wasm?{"php-wasm": {npm: {name: "lean-bridge-"+fixture+"-wasm",version: "1.0.0"},composer: {name: "lean-bridge-"+fixture+"/wasm",version: "1.0.0"}}}:php?{"php-native": {name: "lean-bridge-"+fixture+"/api",version: "1.0.0"}}:Object.fromEntries(["c","cpp"].map(k=>[k,{name: fixture,version: "1.0.0"}]));
	const config={schemaVersion: 1,modules: variant?[name,"Variants.Extra","PhpVariants"]:[name],targets,...route==="ordinary-source"?{exports: signatures.map(s=>s.name)}:{}};
	const scratch=await mkdtemp(join(tmpdir(),"lb-container-author-"));
	try
	{
		const get=f=>git("show",product+":"+base+f);
		const lean={[name]: get(name+".lean")};
		for(const f of ["LICENSE","lean-toolchain","lakefile.toml","package.json"])await writeFile(join(scratch,f),variant&&f==="lakefile.toml"?get(f)+"\n[[lean_lib]]\nname = \"PhpVariants\"\n":get(f),{flag: "wx"});
		if(variant)
		{
			lean["Variants.Extra"]=git("show",product+":tests/fixtures/variant-consumers/Extra.lean");
			lean.PhpVariants=git("show",product+":tests/fixtures/variant-consumers/PhpVariants.lean");await mkdir(join(scratch,"Variants"));
		}
		for(const [module,b] of Object.entries(lean))await writeFile(join(scratch,module.replaceAll(".","/")+".lean"),b,{flag: "wx"});
		for(const [n,data] of [["lean-bridge.exports.json",config],...route==="reviewed-ir"?[["reviewed.binding-ir.json",review]]:[]])
		{
			const raw=await readFile(join(dir,n));assert.equal(raw.toString(),canonicalJson(data));await writeFile(join(scratch,n),raw,{flag: "wx"});
		}
		const tree=(await inspectLeanProject(scratch)).sourceTreeSha256,model=JSON.parse(await readFile(join(dir,"model.json")));
		assert.equal(model.sourceIdentity.sourceTreeSha256,tree);
		for(const [module,b] of Object.entries(lean))assert.deepEqual(model.sourceIdentity.modules.filter(m=>m.module===module).map(m=>m.source.sha256),[sha256(b)]);
		assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,route==="reviewed-ir"?canonicalJson(review):null);return tree;
	}finally
	{await rm(scratch,{recursive: true});}
}
