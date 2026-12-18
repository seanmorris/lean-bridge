/** @file One asynchronous signature per language and author route; the peer and synchronous iterators earn none. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {deriveJvmCursors,deliveryReceipt,jvmCursorSources} from "./candidate-jvm-worker-cursors.mjs";
import {workerDonor} from "./candidate-jvm-worker-delivery.mjs";

const name="jvm-async-iterators",pinned="a5d5c713b0348ce27c15ea71c9c9eef60b5b43f2477a4e1b7e8029e9d187eb3c";
/**
 * Register verified positions for Java and Kotlin asynchronous cursor signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addJvmCursorCells(exact,ledger,read)
{
	const p=ledger.jvmAsyncIterators;if(!p)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(p.sha256,pinned);assert.ok(Number.isSafeInteger(p.voComment)&&p.voComment>0);
	const receipt=key=>{const b=read(key),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));return [r,sha256(b)];};
	const [r,h]=receipt(name),[d,dh]=receipt("jvm-workers"),[v,vh]=receipt("jvm-worker-delivery");
	assert.deepEqual([h,dh,vh,ledger.jvmWorkers.sha256,ledger.jvmWorkerDelivery.sha256],[pinned,workerDonor,deliveryReceipt,workerDonor,deliveryReceipt]);
	const inputs=jvmCursorSources(f=>readFileSync(new URL("../../tests/fixtures/jvm-host-workers/"+f,import.meta.url)));
	const routes=["ordinary","reviewed"],packs=Object.fromEntries(routes.map(k=>[k,{facades: r.routes[k].facades,sites: r.routes[k].sites}]));
	assert.deepEqual(r,deriveJvmCursors(v,d,packs,inputs));assert.deepEqual([p.comparison,p.log,p.hosted],[r.comparison,r.log,r.hosted]);
	const keys=routes.flatMap(s=>["java","kotlin"].map(h=>[h,"async-iterator",s==="ordinary"?"ordinary-source":"reviewed-ir","signature"].join("/")));
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
