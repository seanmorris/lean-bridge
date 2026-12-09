/** Replay one complete PHP-Wasm suite from the original uploads, even when a different suite failed. */
import assert from "node:assert/strict";
import {realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {directFinRoutes} from "./lib/candidate-direct-fin.mjs";
import {zendSignatureInputs,zendSignaturePins} from "./lib/candidate-zend-signatures.mjs";
import {fetchZendSignatureOrigin,zendSignatureProducer} from "./lib/candidate-zend-signature-origin.mjs";
import {replayZendSignatureRoute} from "./lib/candidate-zend-signature-replay.mjs";

const [checkout,id,out,...zips]=process.argv.slice(2);
assert.ok(checkout&&Object.hasOwn(zendSignaturePins,id)&&out&&[0,2].includes(zips.length),"Expected CHECKOUT SUITE NEW_RECEIPT [ORDINARY_ZIP REVIEWED_ZIP]");
const origin=fetchZendSignatureOrigin(id),{verifier}=zendSignatureProducer,inputs=await zendSignatureInputs(await realpath(checkout),id);
const routes={},groups={},uploads={},hash=x=>sha256(canonicalJson(x));
for(const [i,route] of directFinRoutes.entries()){
	const a=origin.uploads[route],{group,records}=await withBoundedCandidateArchive(a,zips[i],128,root=>replayZendSignatureRoute(root,id,route,verifier,origin,inputs));
	routes[route]={group,packages:records.first.packages,trials:{first:records.first.trial,second:records.second.trial}};
	groups[route]=hash(group);uploads[route]={id:a.id,bytes:a.size_in_bytes,digest:a.digest};
	console.log("Verified both "+id+" "+route+" PHP-Wasm handoffs and installed callers.");
}
assert.equal(hash(groups),origin.comparison[id]);assert.notEqual(routes["ordinary-source"].trials.first.release.receipt,routes["reviewed-ir"].trials.first.release.receipt);
const compact={schemaVersion:1,scope:"installed-php-wasm-signatures",suite:id,candidate:corpusCandidate,verifier,routes,hosted:{...origin.hosted,uploads},comparison:origin.comparison[id],log:origin.log};
await writeFile(out,canonicalJson(compact),{flag:"wx"});console.log("Verified "+id+" PHP-Wasm receipt: "+hash(compact));
