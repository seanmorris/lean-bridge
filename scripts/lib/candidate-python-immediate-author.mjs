/** @file Recreate Counting's source tree independently; only the reviewed tree includes the actual public IR. */
import assert from "node:assert/strict";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
/**
 * Verify the Python immediate-operation fixture against its public declarations.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param ir - Public binding IR for this author route.
 * @param get - Read the named input from the candidate.
 * @param inspect - Inspect the recorded producer output.
 */
export async function immediatePythonAuthor(route,ir,get,inspect)
{
	assert.ok(["ordinary","reviewed"].includes(route));const scratch=await mkdtemp(join(tmpdir(),"lb-counting-author-"));
	try
	{
		const iterators=[["numbers","next","finish"],["checked","checkedNext","finish"],["units","nextUnit","writes"]].map(([a,b,c])=>({open: "Counting."+a,next: "Counting."+b,close: "Counting."+c}));
		const config={schemaVersion: 1,modules: ["Counting"],nativeEffects: ["filesystem"],iterators,targets: {pypi: {name: "lean-counting",version: "1.0.0"}}};
		if(route==="ordinary")config.exports=["Counting.counts",...iterators.map(s=>s.open)];
		else await writeFile(join(scratch,"counting.binding-ir.json"),ir,{flag: "wx"});
		for(const [p,b] of Object.entries({
			"Counting.lean": get("tests/fixtures/python-sync-iterator/Counting.lean")
			, LICENSE: get("LICENSE")
			, "lean-toolchain": "leanprover/lean4:v4.32.2\n"
			, "lakefile.toml": 'name = "counting"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Counting"\n'
			, "lean-bridge.exports.json": canonicalJson(config)}))await writeFile(join(scratch,p),b,{flag: "wx"});
		return {tree: (await inspect(scratch)).sourceTreeSha256,configuration: sha256(canonicalJson(config)),review: route==="reviewed"?sha256(ir):null};
	}finally
	{await rm(scratch,{recursive: true});}
}
