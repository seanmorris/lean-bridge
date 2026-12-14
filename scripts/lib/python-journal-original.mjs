/** @file Authenticate the two successful original Python Journal lanes inside their shared native-IO job. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {assertNativeIoOrigin,nativeIoOrigin} from "./candidate-native-io-origin.mjs";
export const pythonJournalAbis=["311","312"],pythonJournalRoutes=["ordinary","reviewed"];
export const pythonJournalOriginalHashes={"311": "82d191f8abd19ec89d9282fd1b05a1ce3da874d6ce2df71339bb25fa82dbf1ed","312": "3b9dc1361ef3273125c4db2cb05ca80961f863d933c92d837300b7bc5d2f6d39"};
/**
 * Read a complete original acceptance, not the outcome of an unrelated native lane.
 *
 * @param abi - CPython 311 or 312.
 */
export function pythonJournalOriginal(abi)
{
	assert.ok(pythonJournalAbis.includes(abi));const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/journal-python"+abi+".json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),pythonJournalOriginalHashes[abi]);assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.suite,"journal-python"+abi);return r;
}
/** Authenticate both selected successful steps, uploads and their original terminal job log. */
export function fetchPythonJournalOriginals()
{
	const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+nativeIoOrigin.run),job=api("jobs/"+nativeIoOrigin.job),log=corpusApi("jobs/"+nativeIoOrigin.job+"/logs"),records={};for(const abi of pythonJournalAbis)
	{
		const old=pythonJournalOriginal(abi),artifact=api("artifacts/"+old.hosted.upload);assertNativeIoOrigin("journal-python"+abi,run,job,artifact);assert.deepEqual([artifact.id,artifact.size_in_bytes,artifact.digest],[old.hosted.upload,old.hosted.bytes,old.hosted.digest]);assert.equal(sha256(log),old.log);records[abi]={old,artifact};
	}const events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));return {records,events};
}
