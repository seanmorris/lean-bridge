/** @file Validate author inputs; optional historical models validate the checker, never an installed cell. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {zendCallbackPins,zendCallbackInputs} from "./lib/candidate-zend-refined-callbacks.mjs";
const [cwd,option,...extra]=process.argv.slice(2);assert.ok(cwd&&!extra.length&&(!option||option==="--check-historical-models"));
for(const [suite,artifact] of [["fin","0012"],["subtype","0014"]])
{
	const {load,configure,checkModel,client,bounds,adapt}=await zendCallbackInputs(cwd,suite);
	for(const bytes of [client["php-wasm"],bounds["php-wasm"]])for(const mode of ["weak","strict"])
	{
		const src=adapt(bytes,mode);
		assert.ok(src.includes("declare(strict_types="+(mode==="weak"?0:1)+");"));
		execFileSync("php",["-l"],{input: src});
	}
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	const tmp=await mkdtemp(join(tmpdir(),"zend-callback-authors-"));
	try
	{for(const [route,short] of [["ordinary-source","ordinary"],["reviewed-ir","reviewed"]])
	{
		const author=join(tmp,short);await configure(author,route);
		assert.equal((await inspectLeanProject(author)).sourceTreeSha256,zendCallbackPins[suite].trees[route]);
		if(option)
		{
			for(const pass of [0,1])
			{
				const p="docs/evidence/php-wasm-entry-hosted-20261025/artifacts/"+artifact+"/output/php-wasm-callback-entry-ci/callback-"+suite+"/"+short+"/build-"+pass+"/model.json";
				const m=JSON.parse(execFileSync("git",["show","HEAD:"+p],{cwd,maxBuffer: 16*2**20}));
				assert.equal(checkModel(m,route).length,4);
			}
		}
		console.log(suite+"/"+route+": checked author"+(option?" and both historical compiler models (no install credit)":""));
	}}finally
	{await rm(tmp,{recursive: true});}
}
