/** @file Collect twelve actual historical archive replays as controls; none are repaired-release witnesses. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {managedCallbackParents,checkManagedRefinementInstalls} from "./lib/repaired-managed-refinement-deliveries.mjs";
const [dir,out,...rest]=process.argv.slice(2);assert.ok(dir&&out&&!rest.length);const controls={};
for(const kind of Object.keys(managedCallbackParents))
{
	const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/managed-callback-"+kind+".json",import.meta.url));assert.equal(sha256(raw),managedCallbackParents[kind]);const old=JSON.parse(raw);
	controls[kind]={};
	for(const route of ["ordinary","reviewed"])
	{
		const local={};
		for(const target of ["nuget","maven","php-native"])
		{
			const src=await readFile(join(dir,kind+"-"+route+(target==="nuget"?"":"-"+target)+".json")),r=JSON.parse(src);assert.equal(src.toString(),canonicalJson(r));
			assert.deepEqual([r.scope,r.kind,r.route,r.parent,r.product,r.upload],["historical-managed-callback-named-"+target,kind,route,managedCallbackParents[kind],old.candidate,old.hosted.uploads["first-"+route].upload]);
			local[target==="php-native"?"composer":target]=r.local;
		}
		checkManagedRefinementInstalls(kind,old.trials[0].packs[route],old.callers,local);controls[kind][route]=local;
	}
}
const bytes=canonicalJson({scope: "historical-managed-refinement-install-controls",parents: managedCallbackParents,controls});await writeFile(out,bytes,{flag: "wx"});console.log("Verified historical source-free callback installs: "+sha256(bytes));
