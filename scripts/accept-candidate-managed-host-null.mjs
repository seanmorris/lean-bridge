/** @file Match the independent downstream run, its actual ZIP and its step log to both local package inspections. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fiveOriginal} from "./lib/candidate-five-origin.mjs";
import {checkManagedExecution,managedInspections} from "./lib/candidate-managed-null-cells.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";

const [jvm,dotnet,id,destination,...rest]=process.argv.slice(2);assert.ok(jvm && dotnet && id && destination && !rest.length);
const {a,run,job,lane,log,events}=fiveOriginal("managed-null-replay",id);
const groups=await withBoundedCandidateArchive(a,null,1,async root=>{
	assert.deepEqual((await readdir(root)).sort(),["dotnet.json","jvm.json"]);
	const out={},expected=[];
	for(const [group,path] of Object.entries({jvm,dotnet}))
	{
		const local=await readFile(resolve(path));assert.equal(sha256(local),managedInspections[group]);
		const bytes=await readFile(join(root,group+".json")),record=JSON.parse(bytes);
		assert.equal(bytes.toString(),canonicalJson(record));assert.equal(local.toString(),canonicalJson(checkManagedExecution(record,group)));
		for(const row of record.rows)
		{
			expected.push(group+" "+row.route+": verify original upload "+record.hosted.uploads[row.route].id);
			expected.push(group+" "+row.route+" execute: "+sha256(canonicalJson(row)));
		}
		expected.push(group+" original execute receipt: "+sha256(bytes));out[group]=record;
	}
	assert.deepEqual(events.filter(e=>/^(jvm|dotnet) (original execute receipt:|(?:ordinary|reviewed)(?:: verify original upload| execute:))/u.test(e)),expected);
	return out;
});
const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
const bytes=canonicalJson({schemaVersion: 1,scope: "replayed-managed-host-null",candidate,verifier: lane.verifier,hosted,log: sha256(log),groups});
await writeFile(resolve(destination),bytes,{flag: "wx"});console.log("Matched all four managed archives: "+sha256(bytes));
