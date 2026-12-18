/** @file Authenticate Rust Journal's original installed IO acceptance independently of repaired builds. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {assertNativeIoOrigin,ioProducer} from "./candidate-native-io-origin.mjs";
export const rustJournalOriginalHash="2cfbaca7fdf70f23f017600ff75682d6a797ff9ab71f3586e7d5236ac2ef760f";
export const rustJournalRoutes=["ordinary-source","reviewed-ir"];
/**
 * Map one matrix author path to the original producer's directory name.
 *
 * @param route - Ordinary source or independent reviewed IR.
 */
export const rustJournalRoute=route=>{assert.ok(rustJournalRoutes.includes(route));return route==="ordinary-source"?"ordinary":"reviewed";};
/** Read the immutable original acceptance, never a repaired producer's claim. */
export function rustJournalOriginal()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/journal-rust.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),rustJournalOriginalHash);assert.equal(raw.toString(),canonicalJson(r));return r;
}
/** Require the original successful job, exact upload bytes and ordered terminal log. */
export function fetchRustJournalOriginal()
{
	const old=rustJournalOriginal(),lane=ioProducer("journal-rust"),api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=api("jobs/"+lane.job),artifact=api("artifacts/"+old.hosted.upload);assertNativeIoOrigin("journal-rust",run,job,artifact);
	assert.deepEqual([artifact.id,artifact.size_in_bytes,artifact.digest],[old.hosted.upload,old.hosted.bytes,old.hosted.digest]);const log=corpusApi("jobs/"+job.id+"/logs");assert.equal(sha256(log),old.log);
	const events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));return {old,artifact,events};
}
