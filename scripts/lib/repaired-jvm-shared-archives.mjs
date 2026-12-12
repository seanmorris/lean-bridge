/** @file Retain both Maven build records but store identical JAR and POM bytes only once. */
import assert from "node:assert/strict";
import {lstat,readFile,unlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {jvmFixtures} from "./candidate-jvm-corpus.mjs";

/**
 * Return only the original four package paths for this JVM corpus fixture.
 *
 * @param fixture - Original corpus suite.
 */
export function sharedJvmPaths(fixture)
{
	assert.ok(Object.hasOwn(jvmFixtures,fixture));const [,slug]=jvmFixtures[fixture];
	return ["ordinary-source","reviewed-ir"].flatMap(route=>["jar","pom"].map(ext=>route+"/handoff/archives/"+slug+"-1.0.0."+ext));
}
/**
 * Check both original copies against the verified second-build receipts before retiring only the redundant copies.
 *
 * @param base - Owned evidence directory for this fixture on the hosted runner.
 * @param fixture - Suite selected by the producer.
 * @param rows - Verified public package rows for the second build, already compared to the first.
 */
export async function retainJvmSecondByReference(base,fixture,rows)
{
	const refs={};for(const path of sharedJvmPaths(fixture))
	{
		const [route,,...parts]=path.split("/"),row=rows.find(r=>r.path===route),artifact=row.artifacts.find(a=>a.path===parts.join("/"));
		assert.ok(artifact&&artifact.bytes>0&&artifact.bytes<=64*2**20);const files=["first","second"].map(p=>join(base,p,path));
		for(const f of files)
		{const stat=await lstat(f);assert.ok(stat.isFile());assert.equal(stat.size,artifact.bytes);}
		const first=await readFile(files[0]);assert.equal(sha256(first),artifact.sha256);assert.deepEqual(await readFile(files[1]),first);
		refs[path]={bytes: artifact.bytes,sha256: artifact.sha256};
	}
	const raw=canonicalJson(refs);await writeFile(join(base,"second/shared-archives.json"),raw,{flag: "wx"});
	for(const path of sharedJvmPaths(fixture))await unlink(join(base,"second",path));
	return sha256(raw);
}
