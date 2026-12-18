/** @file Read a single terminal producer and pair its Actions upload digest with its own completion. */
import assert from "node:assert/strict";

/**
 * Use the steps in the attempt response. A separate jobs/{id} response can
 * still show a running upload even after the attempt records its completion.
 *
 * @param api - JSON reader relative to the repository's Actions endpoint.
 * @param run - Terminal first-attempt run returned by GitHub.
 */
export function singleAttemptJob(api,run)
{
	assert.ok(Number.isSafeInteger(run.id) && run.id>0);
	assert.deepEqual([run.status,run.run_attempt],["completed",1]);
	const page=api("runs/"+run.id+"/attempts/1/jobs?per_page=1");
	assert.equal(page.total_count,1);assert.equal(page.jobs.length,1);
	const [job]=page.jobs;
	assert.deepEqual([job.run_id,job.run_attempt,job.status],[run.id,1,"completed"]);
	return job;
}

/**
 * Pair the selected upload's terminal name, size and ID with the digest for
 * that same upload, not an earlier sibling in the same multi-suite job.
 *
 * @param events - Timestamp-stripped runner events, in their original order.
 * @param artifact - API metadata for the selected archive.
 */
export function checkUploadEvent(events,artifact)
{
	const prefix="SHA256 digest of uploaded artifact is ";
	const finish="Artifact "+artifact.name+" has been successfully uploaded! Final size is "+artifact.size_in_bytes+" bytes. Artifact ID is "+artifact.id;
	let digest=null,matches=0;
	for(const event of events)
	{
		if(event.startsWith(prefix)) digest="sha256:"+event.slice(prefix.length);
		else if(event.startsWith("Artifact ") && event.includes(" has been successfully uploaded!"))
		{
			if(event===finish)
			{assert.equal(digest,artifact.digest,"Wrong digest for "+artifact.name);matches++;}
			digest=null;
		}
	}
	assert.equal(matches,1,"Expected exactly one completed upload of "+artifact.name);
}
