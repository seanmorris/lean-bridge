/** @file Replay the two original passes of each authenticated candidate suite. */
import assert from "node:assert/strict";
import { access,readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";

/**
 * Bind the original test and caller, require each second package to match the
 * first, and require position-level agreements across both passes and routes.
 *
 * @param input - Suite-specific archive validation, source and observation hooks.
 */
export async function replayPackageSuites(input)
{
	const {root,fixtures,profile,checkBuild,file,sources,positionFacts,inspect}=input;
	const results={}, scopes={}, originals={};
	for(const fixture of Object.keys(fixtures))
	{
		const first=join(root,fixture,"first"), test=sha256(file("tests/"+profile+"-"+fixture+".test.mjs"));
		originals[fixture]={};
		for(const pass of ["first","second"])
		{
			const dir=join(root,fixture,pass), shared=pass==="first" ? undefined : first;
			const rows=await checkBuild(dir,fixture,shared);
			assert.equal(await readFile(join(dir,"test.sha256"),"utf8"),test+"\n");
			originals[fixture][pass]={test,tap: sha256(await readFile(join(dir,"run.tap"))),report: sha256(await readFile(join(dir,"report.json")))};
			if(!shared) results[fixture]=rows; else assert.deepEqual(rows,results[fixture]);
			for(const row of rows)
			{
				if(shared) await assert.rejects(access(join(dir,row.path,"handoff",row.archive.path)),{code: "ENOENT"});
				assert.equal(sha256(sources[fixture]),row.facts.caller);
				await inspect(fixture,row,join(dir,row.path));
				const model=JSON.parse(await readFile(join(dir,row.path,"model.json")));
				const facts=positionFacts(fixture,model.bindingIr,sources[fixture]);
				if(scopes[fixture]) assert.deepEqual(facts,scopes[fixture]); else scopes[fixture]=facts;
			}
		}
	}
	return {results,scopes,originals};
}
