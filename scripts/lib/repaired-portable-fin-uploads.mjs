/** @file Associate each pair of comparison hashes with the upload immediately following them in the original job log. */
import assert from "node:assert/strict";
import {portableFinOrigin} from "./stock-portable-fin-origin.mjs";
/**
 * Match the portable Fin job events to the uploaded comparisons.
 *
 * @param events - Ordered events from the hosted job.
 * @param uploads - Archive metadata from the hosted job.
 */
export function portableFinUploadComparisons(events,uploads)
{
	const sections={};let from=0;
	for(const suite of ["language-fin","option-fin"])
	{
		const a=uploads[suite];assert.equal(a.expired,false);
		const boundary="Artifact "+a.name+" has been successfully uploaded! Final size is "+a.size_in_bytes+" bytes. Artifact ID is "+a.id;
		const end=events.indexOf(boundary);assert.ok(end>from);assert.equal(events.lastIndexOf(boundary),end);
		const section=events.slice(from,end);
		const rows=section.flatMap(line=>line.match(/^(ordinary|reviewed) candidate language Fin receipt ([a-f0-9]{64})$/u)?.slice(1)??[]);
		assert.deepEqual([rows.length,rows[0],rows[2]],[4,"ordinary","reviewed"]);assert.notEqual(rows[1],rows[3]);
		assert.equal(section.filter(line=>line==="SHA256 digest of uploaded artifact is "+a.digest.slice(7)).length,1);
		sections[suite]={ordinary: rows[1],reviewed: rows[3]};from=end+1;
	}
	assert.equal(events.slice(from).some(line=>line.includes(" candidate language Fin receipt ")),false);
	assert.equal(new Set(Object.values(sections).flatMap(s=>Object.values(s))).size,4);return sections;
}
/**
 * Read and verify the hosted portable Fin uploads.
 */
export function readHostedPortableFinUploads()
{
	const ids={run: 49095244506,job: 151020640734},a=portableFinOrigin("language-fin","ordinary",ids),b=portableFinOrigin("option-fin","ordinary",ids);
	assert.deepEqual(a.events,b.events);assert.equal(a.origin.log,b.origin.log);
	const bySuite={"language-fin": a,"option-fin": b},c=portableFinUploadComparisons(a.events,Object.fromEntries(Object.entries(bySuite).map(([k,v])=>[k,v.upload])));
	return Object.fromEntries(Object.entries(bySuite).map(([k,v])=>[k,{origin: v.origin,comparisons: c[k]}]));
}
