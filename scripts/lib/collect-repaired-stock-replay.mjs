/** @file Authenticate an independent receiver's terminal job, route markers, single upload, and canonical receipt. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertTrialNames} from "./candidate-trial-handoff.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./candidate-bounded-archive.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Collect the stock replay events and bind them to their producer.
 *
 * @param out - Destination for the verified release packages.
 * @param options - Workflow parameters and expected replay markers.
 * @param options.spec - Producer settings for this suite.
 * @param options.ids - Hosted run and job identifiers.
 * @param options.markers - Expected markers in the hosted log.
 * @param options.finish - Terminal marker for a successful comparison.
 * @param options.file - Path to the published package.
 * @param options.producer - Verified producer receipt.
 */
export async function collectStockReplay(out,{spec,ids,markers,finish,file,producer})
{
	const origin=fetchCandidateTrialOrigin({...spec,group: "receipt"
		, checkOrder: events=>{
			const notes=events.filter(e=>e.startsWith(finish));assert.equal(notes.length,1);
			const digest=notes[0].slice(finish.length);assert.match(digest,/^[a-f0-9]{64}$/u);
			assert.deepEqual(events.filter(e=>markers.includes(e)||e.startsWith(finish)),[...markers,notes[0]]);
			return {series: {receipt: [digest]},comparison: digest};
		}
	},ids);
	const a=origin.uploads.receipt;
	return withBoundedCandidateArchive(a,null,2,async dir=>{
		await assertTrialNames(dir,[file]);const raw=await readFile(join(dir,file)),result=JSON.parse(raw);
		assert.equal(raw.toString(),canonicalJson(result));assert.equal(sha256(raw),origin.comparison);
		assert.deepEqual([result.candidate,result.verifier,result.hosted.run,result.hosted.job],[workshopPackageProduct,...producer]);
		const replay={...origin.hosted,verifier: spec.verifier,log: origin.log,receipt: sha256(raw),upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}};
		const bytes=canonicalJson({result,replay});await writeFile(out,bytes,{flag: "wx"});return sha256(bytes);
	});
}
