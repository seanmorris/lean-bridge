/** @file Collect only authenticated original Rust handoffs and actual isolated stock executions. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {rustDialsProducer} from "./lib/candidate-rust-dials-archive.mjs";
import {rustDialsOriginal,rustDialsOriginalHash} from "./lib/rust-dials-original.mjs";
import {rustDialsScope,checkRustDialsControl} from "./lib/rust-dials-keys.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(root&&destination&&!extra.length);const read=async p=>JSON.parse(await readFile(p)),old=rustDialsOriginal(),records={};
for(const route of dialsRoutes)
{
	const r=await read(join(root,route+"-control/origin.json"));assert.deepEqual([r.schemaVersion,r.product,r.original,r.route],[1,corpusCandidate,rustDialsOriginalHash,route]);assert.deepEqual(r.origin,{hosted: old.hosted,log: old.log,comparison: old.comparison});assert.deepEqual(r.sources,old.routes[route].group.sources);assert.deepEqual(r.originalGroup,old.routes[route]);
	records[route]={original: r.originalGroup,data: r.data,opened: r.opened,stock: await read(join(root,"stock-"+route+".json"))};
}
const result={schemaVersion: 1,scope: rustDialsScope,product: corpusCandidate,verifier: rustDialsProducer.verifier,sources: old.routes["ordinary-source"].group.sources,registry: await read(join(root,"registry/dependencies.json")),provenance: {kind: "authenticated-historical-control",acceptance: rustDialsOriginalHash,hosted: {run: rustDialsProducer.run,job: rustDialsProducer.job,attempt: 1},log: old.log,comparison: old.comparison,uploads: old.hosted.uploads},records};checkRustDialsControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified both stock Rust Dials controls "+sha256(raw));
