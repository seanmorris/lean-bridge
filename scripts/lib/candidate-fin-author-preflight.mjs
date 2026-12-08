/** @file Reconcile independent R2 with fresh Lean elaboration before building a Wasm engine. */
import assert from "node:assert/strict";
import {cp,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson} from "../../src/capsule/node.mjs";
import {finContract,finFixture,finSelection} from "./candidate-npm-fin-callbacks.mjs";
import {dependentPaths} from "./candidate-dependent-contract.mjs";

/**
 * Use the pinned candidate compiler, its normal entry selection and actual Lean toolchain.
 *
 * @param engineRoot - Clean checkout of the pinned release candidate.
 * @param load - Module loader rooted at that checkout.
 * @param prefix - Local Lean installation matching the candidate toolchain.
 */
export async function elaborateFinAuthors(engineRoot,load,prefix)
{
	const {prepareLakeEntryIntent}=await load("src/build/lake-entry-intent.mjs");
	const {resolveLakeBuildWorkspace}=await load("src/build/lake-build-workspace.mjs");
	const {elaborateLakeEntryModules}=await load("src/build/lake-entry-elaboration.mjs");
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	const {readReviewedSource}=await load("src/analyze/reviewed-source.mjs");
	const {generateJavaScriptPackage}=await load("src/backends/javascript/generate.mjs");
	const leanPrefix=await realpath(prefix),root=await mkdtemp(join(tmpdir(),"lb-fin-author-"));
	try
	{
		for(const route of dependentPaths)
		{
			const dir=join(root,route),selected=finSelection(route);
			await cp(join(engineRoot,finFixture),dir,{recursive: true});
			await writeFile(join(dir,"lean-bridge.exports.json"),canonicalJson(selected.configuration),{flag: "wx"});
			if(selected.reviewed) await writeFile(join(dir,"api.binding-ir.json"),canonicalJson(selected.expected),{flag: "wx"});
			const intent=await prepareLakeEntryIntent({projectRoot: dir}),entries=intent.document.modules;
			const workspace=await resolveLakeBuildWorkspace({snapshot: intent.lakeSnapshot,modules: entries.map(x=>x.module),leanPrefix});
			try
			{
				const inventory=await inspectLeanProject(dir),reviewedBindingIr=await readReviewedSource(dir,inventory)??undefined;
				assert.equal(Boolean(reviewedBindingIr),selected.reviewed);
				const {bindingIr}=await elaborateLakeEntryModules({inventory,reviewedBindingIr,entries,workspace,leanPrefix,engineRoot});
				const ir=bindingIr.document;
				finContract(ir,generateJavaScriptPackage(ir)["index.d.ts"]);console.log(route+": fresh Lean matches reviewed bounded callbacks");
			}
			finally
			{await workspace.dispose();}
		}
	}
	finally
	{await rm(root,{recursive: true});}
}
