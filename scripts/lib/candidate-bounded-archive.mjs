/** @file Open one authenticated original Actions ZIP at a time; never remove a caller's retained copy. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,realpath,rm,stat,statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { callbackSubtypeHostedDigest as hash,extractCallbackSubtypeHostedArtifact as extract } from "../../tests/helpers/callback-subtype-hosted-archive.mjs";
import { downloadOwnedCandidateZip } from "./owned-candidate-replay.mjs";

/**
 * Check available space both before downloading and before expanding. The
 * metadata itself must already have been checked against the intended job.
 *
 * @param a - Authenticated original artifact metadata.
 * @param saved - Optional path to an existing original ZIP (read-only).
 * @param maxMiB - Upper bound for uncompressed payload in this suite.
 * @param inspect - Callback receiving the extracted archive root.
 */
export async function withBoundedCandidateArchive(a,saved,maxMiB,inspect)
{
	const mib=1024**2,temp=tmpdir(),available=async()=>{const s=await statfs(temp); return s.bsize*s.bavail;};
	assert.ok(Number.isSafeInteger(maxMiB) && maxMiB>0 && maxMiB<=512);
	assert.ok(Number.isSafeInteger(a.size_in_bytes) && a.size_in_bytes>0 && a.size_in_bytes<=maxMiB*mib);
	assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.ok(await available()>(saved ? 0 : a.size_in_bytes)+128*mib,"Insufficient temporary space to receive original ZIP");
	const scratch=await mkdtemp(join(temp,"lb-candidate-archive-")); let unpacked;
	try
	{
		const zip=saved ? await realpath(saved) : join(scratch,"original.zip");
		if(!saved) await downloadOwnedCandidateZip(a,zip);
		assert.equal((await stat(zip)).size,a.size_in_bytes); assert.equal("sha256:"+await hash(zip),a.digest);
		const listing=execFileSync("unzip",["-Z","-t",zip],{encoding: "utf8",env: {...process.env,LC_ALL: "C"}});
		const size=Number(listing.match(/(\d+) bytes uncompressed/u)?.[1]);
		assert.ok(size>0 && size<=maxMiB*mib && await available()>size+96*mib,"Unexpected expansion or insufficient temporary space");
		unpacked=await extract(zip); return await inspect(unpacked.root);
	}
	finally
	{
		if(unpacked) await rm(unpacked.root,{recursive: true,force: true});
		await rm(scratch,{recursive: true,force: true});
	}
}
