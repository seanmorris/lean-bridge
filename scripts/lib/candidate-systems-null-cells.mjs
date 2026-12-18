/** @file Credit the unaffected installed Rust caller while preserving every unsuccessful or assisted systems result. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {systemsNullJob} from "./candidate-systems-null-route.mjs";
import {systemsHostNull,systemsPositions} from "./candidate-systems-null-packages.mjs";

export const systemsInspection="1bd43ad3d70523c5b7fadb05ea18fbba28dcfb4c3dc0e8d8b07cd5635aa88732";
export const systemsConsumer={verifier: "3b2d0b110894362e2186cc644ae8b2e473e64e4b",run: 48150560129,job: 147776236101};
const name="systems-host-null",digest=o=>sha256(canonicalJson(o));
/**
 * Validate the actual partial result, not just overall job status or successful assisted runs.
 * The WIT harness supplied its own rpath during compilation, so it does not prove the default link flags.
 *
 * @param r - Original archived downstream report.
 */
export function checkSystemsConsumer(r)
{
	assert.deepEqual([r.schemaVersion,r.candidate,r.scope,r.verifier],[1,corpusCandidate,"systems-host-null-execute",systemsNullJob.verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.conclusion],[systemsNullJob.run,systemsNullJob.job,1,"success"]);
	assert.deepEqual(r.rows.map(row=>row.route),["ordinary","reviewed"]);
	for(const row of r.rows)
	{
		assert.deepEqual(Object.keys(row.local).sort(),Object.keys(systemsHostNull).sort());
		for(const [profile,{checks,ext}] of Object.entries(systemsHostNull))
		{
			const v=row.local[profile],pkg=row.packages[profile],expected={code: 0,stdout: "host-null-"+profile+":"+checks+"\n",stderr: ""};
			assert.deepEqual([v.program,v.first,v.assisted,v.archive,v.caller,v.receiptSha256,v.packageFileSetSha256],["consumer",checks,expected,pkg.archive,row.sources["tests/fixtures/host-null-consumers/"+profile+"."+ext],pkg.inner,pkg.fileSet]);
			assert.match(v.executable,/^[a-f0-9]{64}$/u);assert.deepEqual(pkg.positions,systemsPositions);
			if(["c","cpp"].includes(profile))
				assert.deepEqual(v.unaided,{code: 127,stdout: "",stderr: "<application>/deployed/consumer: error while loading shared libraries: libhost_null_demo.so: cannot open shared object file: No such file or directory\n"});
			else assert.deepEqual(v.unaided,expected);
		}
	}
	const inspection={...r,scope: "systems-host-null-inspect",rows: r.rows.map(row=>({...row,local: null}))};
	assert.equal(digest(inspection),systemsInspection);return inspection;
}
/**
 * Add only positions substantiated without a loader override or test-only linker flags.
 *
 * @param exact - Verified release matrix.
 * @param ledger - Pinned archive, job and original receipt digests.
 * @param read - Receipt reader.
 */
export function addSystemsNullCells(exact,ledger,read)
{
	const pin=ledger.systemsHostNull;if(!pin) return 0;
	const bytes=read(name),r=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(r));assert.equal(sha256(bytes),pin.sha256);
	assert.deepEqual([r.schemaVersion,r.candidate,r.scope,r.verifier,ledger.candidate],[1,corpusCandidate,"replayed-"+name,systemsConsumer.verifier,corpusCandidate]);
	assert.deepEqual(r.hosted,{run: systemsConsumer.run,job: systemsConsumer.job,attempt: 1,conclusion: "failure",upload: pin.upload,bytes: pin.bytes,digest: pin.digest});
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0 && Number.isSafeInteger(pin.upload) && pin.upload>0);
	assert.ok(Number.isSafeInteger(pin.bytes) && pin.bytes>0 && pin.bytes<1024**2);assert.match(pin.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.match(pin.log,/^[0-9a-f]{64}$/u);assert.equal(r.log,pin.log);assert.equal(digest(r.report),pin.report);checkSystemsConsumer(r.report);
	const keys=["ordinary-source","reviewed-ir"].flatMap(route=>systemsPositions.map(p=>["rust","host-null",route,p].join("/")));
	assert.equal(new Set(keys).size,10);for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys) exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
