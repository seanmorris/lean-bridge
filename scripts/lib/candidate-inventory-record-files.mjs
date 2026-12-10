/** @file Compare all file pins in one historical evidence record at two explicit Git revisions. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {sha256} from "../../src/capsule/node.mjs";

const oidPattern=/^[0-9a-f]{40}$/u;
const fileBudget=32*1024*1024;

/**
 * Resolve duplicate blobs once and check the size budget before requesting any contents.
 * Matching source files identify bytes, not the execution that consumed them.
 *
 * @param record - One exact record from the pinned inventory.
 * @param candidate - Immutable candidate commit, never a worktree path.
 * @param git - Synchronous Git batch reader accepting (args, stdin) and returning raw bytes.
 * @param maxBytes - Optional smaller limit for a bounded probe.
 */
export function checkRecordFiles(record,candidate,git,maxBytes=fileBudget)
{
	assert.match(candidate,oidPattern);assert.match(record.revision,oidPattern);
	assert.ok(Number.isSafeInteger(maxBytes)&&maxBytes>=0&&maxBytes<=fileBudget);
	const paths=new Set(),refs=[],oids=new Map();
	for(const f of record.files)
	{
		assert.match(f.sha256,/^[0-9a-f]{64}$/u);assert.ok(!["\0","\r","\n"].some(c=>f.path.includes(c)));
		assert.ok(f.path.split("/").every(s=>s&&s!=="."&&s!==".."));assert.ok(!paths.has(f.path),f.path);paths.add(f.path);
		for(const rev of [candidate,record.revision])refs.push(rev+":"+f.path);
	}
	assert.ok(refs.length);
	const format="%(objectname) %(objecttype) %(objectsize)";
	const lines=git(["cat-file","--batch-check="+format],refs.join("\n")+"\n").toString("utf8").trimEnd().split("\n");
	assert.equal(lines.length,refs.length);const resolved=lines.map((line,i)=>{
		if(line===refs[i]+" missing")return null;
		const fields=/^([a-f0-9]{40}) blob (0|[1-9]\d*)$/u.exec(line);assert.ok(fields,line);
		const oid=fields[1],size=Number(fields[2]);assert.ok(Number.isSafeInteger(size));
		if(oids.has(oid))assert.equal(oids.get(oid),size);else oids.set(oid,size);
		return oid;
	});
	const uniqueBytes=[...oids.values()].reduce((n,s)=>n+s,0);assert.ok(Number.isSafeInteger(uniqueBytes));
	const plan={record: record.id,candidate,producer: record.revision,paths: record.files.length,uniqueBlobs: oids.size,uniqueBytes,maxBytes};
	if(uniqueBytes>maxBytes)return {...plan,status: "not-read-budget",bytesHashed: 0};
	const hashes=new Map();let batch=[],size=0;
	const flush=()=>{
		if(!batch.length)return;
		const bytes=git(["cat-file","--batch"],batch.join("\n")+"\n");let pos=0;
		for(const oid of batch)
		{
			const n=oids.get(oid),lf=bytes.indexOf(10,pos);assert.ok(lf>=pos);
			assert.equal(bytes.toString("ascii",pos,lf),oid+" blob "+n);const end=lf+1+n;
			assert.ok(end<bytes.length);assert.equal(bytes[end],10);const body=bytes.subarray(lf+1,end);
			assert.equal(createHash("sha1").update("blob "+n+"\0").update(body).digest("hex"),oid);
			hashes.set(oid,sha256(body));pos=end+1;
		}
		assert.equal(pos,bytes.length);size=0;batch=[];
	};
	for(const [oid,n] of oids)
	{
		if(size+n>2*1024*1024||batch.length>=256)flush();batch.push(oid);size+=n;
	}
	flush();assert.equal(hashes.size,oids.size);
	const status=(oid,expected)=>oid===null?{status: "absent"}:{status: hashes.get(oid)===expected?"match":"different",oid,sha256: hashes.get(oid)};
	const files=record.files.map((f,i)=>({path: f.path,expected: f.sha256,atCandidate: status(resolved[2*i],f.sha256),atProducer: status(resolved[2*i+1],f.sha256)}));
	const totals=k=>Object.fromEntries(["match","different","absent"].map(s=>[s,files.filter(f=>f[k].status===s).length]));
	return {...plan,status: "compared",bytesHashed: uniqueBytes,atCandidate: totals("atCandidate"),atProducer: totals("atProducer"),files};
}
