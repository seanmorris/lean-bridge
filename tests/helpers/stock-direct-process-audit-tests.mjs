/** @file Check the distinct callable lifetime caller and both typed and terminal Pulls outcomes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directProcessAudit,directProcessSites} from "../../scripts/lib/stock-direct-process-audit.mjs";

const read=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
const raw=await read("direct-callable-process-audit.json"),record=JSON.parse(raw);
const lifetime=JSON.parse(await read("direct-callable-sites.json")).cases["npm-corpus"];
const failures=JSON.parse(await read("pulls-failures.json"));
const collect=(caller,pulls)=>directProcessAudit(file=>canonicalJson(file==="npm-corpus.json"?caller:pulls));

test("direct sites use their own guarded corpus, with separate lifetime and failure programs",async()=>{
	assert.equal(sha256(raw),"19bd1991ab927fbbc2171de07d975a5eff2451c912b65b096d2d7f3293a2e2ae");
	const {positions}=await directProcessAudit(record);
	assert.equal(positions.length,60);
	assert.equal(positions.filter(id=>id.endsWith("/signature")).length,20);
	assert.deepEqual((await collect(lifetime,failures)).record,record);
	await assert.rejects(directProcessSites("cargo-corpus",lifetime.parent),/different package/u);
	for(const key of Object.keys(record.audits))
	{
		const changed=structuredClone(record);
		delete changed.audits[key];
		await assert.rejects(directProcessAudit(changed),assert.AssertionError);
	}
});

test("a missing lifetime observation or a truncated browser replay cannot qualify",async()=>{
	const stale=structuredClone(lifetime);
	stale.routes[1].callers["node-typescript"].result.disposed=false;
	await assert.rejects(collect(stale,failures),/npm-corpus.json changed/u);
	const partial=structuredClone(failures);
	delete partial.rows[3].browsers.react.relocated.webkit;
	await assert.rejects(collect(lifetime,partial),/pulls-failures.json changed/u);
});
