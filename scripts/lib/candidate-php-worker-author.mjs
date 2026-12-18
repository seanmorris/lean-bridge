/** @file Reconstruct each original Lean project from Git, not from the producer's reported tree digest. No compilation. */
import assert from "node:assert/strict";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
/**
 * Check the PHP worker project and its reviewed declarations.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param review - Reviewed binding input.
 * @param e - Lean elaboration evidence for the selected worker.
 * @param get - Read the named input from the candidate.
 * @param inspect - Inspect the recorded producer output.
 */
export async function checkPhpWorkerAuthor(route,review,e,get,inspect)
{
	const ids=await phpWorkerAuthorIdentities(route,review,get,inspect);
	for(const [key,value] of Object.entries(ids))assert.deepEqual(e[key],value,key);
	return ids.sourceTreeSha256;
}
/**
 * Collect the worker source and reviewed binding identities.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param review - Reviewed binding input.
 * @param get - Read the named input from the candidate.
 * @param inspect - Inspect the recorded producer output.
 */
export async function phpWorkerAuthorIdentities(route,review,get,inspect)
{
	assert.ok(["ordinary","reviewed"].includes(route));const root=await mkdtemp(join(tmpdir(),"lb-php-worker-author-"));
	try
	{
		const base="tests/fixtures/ruby-host-meter/",src="tests/fixtures/php-host-tasks/";
		const hosts=JSON.parse(get(base+"lean-bridge.hosts.json")),cfg=JSON.parse(get(src+"lean-bridge.exports.json"));
		hosts.types[0].host.targets=["php"];hosts.types[0].documentation.summary="A PHP object with a read method.";
		if(route==="reviewed")
		{delete cfg.exports;await writeFile(join(root,"workshop.binding-ir.json"),review,{flag: "wx"});}
		for(const [name,b] of Object.entries({
			"lean-toolchain": get(base+"lean-toolchain")
			, "lakefile.toml": get(base+"lakefile.toml")
			, "Workshop.lean": get(src+"Workshop.lean")
			, LICENSE: get("LICENSE")
			, "lean-bridge.hosts.json": canonicalJson(hosts)
			, "lean-bridge.exports.json": canonicalJson(cfg)})){
			await writeFile(join(root,name),b,{flag: "wx"});
			}
		const {sourceTreeSha256: tree}=await inspect(root);
		return {sourceTreeSha256: tree,configurationSha256: sha256(canonicalJson(cfg)),hostImportsSourceSha256: sha256(canonicalJson(hosts)),reviewedSourceSha256: route==="ordinary"?null:sha256(review)};
	}finally
	{await rm(root,{recursive: true});}
}
