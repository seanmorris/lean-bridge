/** @file Collect authenticated historical Journal handoffs and actual independent stock Cargo executions. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {ioProducer} from "./lib/candidate-native-io-origin.mjs";
import {rustJournalOriginal,rustJournalOriginalHash,rustJournalRoutes,rustJournalRoute} from "./lib/rust-journal-original.mjs";
import {rustJournalScope,checkRustJournalControl} from "./lib/rust-journal-keys.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(root&&destination&&!extra.length);const read=async p=>JSON.parse(await readFile(p)),old=rustJournalOriginal(),p=ioProducer("journal-rust"),records={};let sources;
for(const route of rustJournalRoutes)
{
	const r=await read(join(root,"control",route,"origin.json"));assert.deepEqual([r.schemaVersion,r.product,r.original,r.route],[1,corpusCandidate,rustJournalOriginalHash,route]);assert.deepEqual(r.origin,{hosted: old.hosted,log: old.log,verifier: p.verifier,comparison: old.comparison});if(sources)assert.deepEqual(r.sources,sources);else sources=r.sources;records[route]={original: old.routes.find(r=>r.route===rustJournalRoute(route)),data: r.data,opened: r.opened,stock: await read(join(root,"stock-"+route+".json"))};
}
const result={schemaVersion: 1,scope: rustJournalScope,product: corpusCandidate,verifier: p.verifier,sources,registry: await read(join(root,"registry/dependencies.json")),provenance: {kind: "authenticated-historical-control",acceptance: rustJournalOriginalHash,hosted: {run: p.run,job: p.job,attempt: 1},log: old.log,comparison: old.comparison,upload: {id: old.hosted.upload,bytes: old.hosted.bytes,digest: old.hosted.digest}},records};checkRustJournalControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified original stock Rust Journal controls "+sha256(raw));
