/** @file Restore an original package set without duplicating its large, content-addressed archives. */
import assert from "node:assert/strict";
import {copyFile,link,mkdir,readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {validatePackageSetReceipt} from "../../src/release/package-set-receipt.mjs";

/**
 * Reject noncanonical JSON before hashing or interpreting a receipt.
 *
 * @param p - Authenticated archive member path.
 */
export const readTrialJson=async p=>{const raw=await readFile(p),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};
/**
 * Reject missing, extra or substituted entries in the restored package set.
 *
 * @param dir - Extracted original directory.
 * @param want - Complete expected member names.
 */
export const assertTrialNames=async(dir,want)=>assert.deepEqual((await readdir(dir)).sort(),[...want].sort());
const extensions={whl: /^archives\/([A-Za-z0-9+_.-]+\.whl)$/u,crate: /^archives\/([A-Za-z0-9+_.-]+\.crate)$/u};
/**
 * Only link regular archive names and hashes named by the producer's original signed-off receipt.
 * Callers subsequently validate the installed package-specific handoff and every referenced digest.
 *
 * @param kind - Whl or crate, selected by the verifier.
 * @param contents - Safely extracted content-addressed archive store.
 * @param base - Hosted trial directory.
 * @param route - Ordinary, reviewed or peer.
 * @param work - New private destination directory.
 * @param inventory - Running map of original archive names and sizes.
 */
export async function restoreTrialHandoff(kind,contents,base,route,work,inventory)
{
	assert.ok(Object.hasOwn(extensions,kind)&&["ordinary","reviewed","peer"].includes(route));
	const f=join(base,route+"-receipt.json"),side=join(base,route+"-receipt.sha256"),r=await readTrialJson(f);
	validatePackageSetReceipt(r);assert.deepEqual(r.packages.map(p=>p.role).sort(),["component","runtime"]);
	assert.equal(await readFile(side,"utf8"),sha256(canonicalJson(r))+"  package-set-receipt.json\n");
	await mkdir(work);const archive=join(work,"archives");await mkdir(archive);
	await copyFile(f,join(work,"package-set-receipt.json"));await copyFile(side,join(work,"package-set-receipt.json.sha256"));
	for(const p of r.packages)
	{
		assert.equal(p.artifacts.length,1);const [a]=p.artifacts,match=a.path.match(extensions[kind]);assert.ok(match);
		assert.match(a.sha256,/^[a-f0-9]{64}$/u);const src=a.sha256+"."+kind,meta={name: match[1],bytes: a.bytes};
		if(Object.hasOwn(inventory,src))assert.deepEqual(meta,inventory[src]);else inventory[src]=meta;
		await link(join(contents,src),join(archive,match[1]));
	}
}
