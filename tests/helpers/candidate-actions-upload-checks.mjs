/** @file Negative controls for attempt-scoped job reads and sibling artifact attribution. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkUploadEvent,singleAttemptJob} from "../../scripts/lib/candidate-actions-upload.mjs";

test("read one terminal first-attempt snapshot, not a cached job detail",()=>{
	const run={id: 42,status: "completed",run_attempt: 1},job={id: 101,run_id: 42,status: "completed",run_attempt: 1},page={total_count: 1,jobs: [job]};
	const paths=[];assert.equal(singleAttemptJob(path=>{paths.push(path);return page;},run),job);
	assert.deepEqual(paths,["runs/42/attempts/1/jobs?per_page=1"]);
	for(const value of [{...page,total_count: 2},{...page,jobs: []}
	, ...[
		{status: "in_progress"},{run_id: 43},{run_attempt: 2}
	].map(edit=>({...page,jobs: [{...job,...edit}]}))])
		assert.throws(()=>singleAttemptJob(()=>value,run));
	assert.throws(()=>singleAttemptJob(()=>page,{...run,run_attempt: 2}));
});

test("bind each original upload to its own digest, name, size and ID",()=>{
	const a={id: 1,name: "first",digest: "sha256:"+"a".repeat(64),size_in_bytes: 133};
	const b={id: 2,name: "second",digest: "sha256:"+"b".repeat(64),size_in_bytes: 255};
	const digest=x=>"SHA256 digest of uploaded artifact is "+x.digest.slice(7);
	const finish=x=>"Artifact "+x.name+" has been successfully uploaded! Final size is "+x.size_in_bytes+" bytes. Artifact ID is "+x.id;
	const events=[digest(a),"Finalizing artifact upload",finish(a),digest(b),"diagnostic",finish(b)];
	checkUploadEvent(events,a);checkUploadEvent(events,b);
	for(const bad of [
		[digest(b),finish(a),digest(a),finish(b)], [digest(b),finish(a),finish(b)]
		, [digest(b),finish(b),digest(b),finish(b)], [digest(b),finish({...b,id: 3})]
		, [digest(b),finish({...b,size_in_bytes: 256})]
		, [digest(b),finish({...b,name: "third"})]
		, [finish(b),digest(b)], ["echo "+digest(b),finish(b)]
	]) assert.throws(()=>checkUploadEvent(bad,b));
});
