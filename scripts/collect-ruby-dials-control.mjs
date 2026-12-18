/** @file Collect only authenticated original Ruby handoffs and actual isolated stock executions. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {rubyDialsProducer} from "./lib/candidate-dials-replay.mjs";
import {rubyDialsOriginal,rubyDialsOriginalHash} from "./lib/ruby-dials-original.mjs";
import {rubyDialsScope,checkRubyDialsControl} from "./lib/ruby-dials-keys.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(root&&destination&&!extra.length);const read=async p=>JSON.parse(await readFile(p)),old=rubyDialsOriginal(),records={};
for(const route of dialsRoutes)
{
	const r=await read(join(root,route+"-control/origin.json"));assert.deepEqual([r.schemaVersion,r.product,r.original,r.route],[1,corpusCandidate,rubyDialsOriginalHash,route]);assert.deepEqual(r.origin,{hosted: old.hosted,log: old.log,comparison: old.comparison});assert.deepEqual(r.sources,old.routes[route].group.sources);assert.deepEqual(r.originalGroup,old.routes[route]);
	records[route]={original: r.originalGroup,data: r.data,opened: r.opened,stock: await read(join(root,"stock-"+route+".json"))};
}
const result={schemaVersion: 1,scope: rubyDialsScope,product: corpusCandidate,verifier: rubyDialsProducer.verifier,sources: old.routes["ordinary-source"].group.sources,provenance: {kind: "authenticated-historical-control",acceptance: rubyDialsOriginalHash,hosted: {run: rubyDialsProducer.run,job: rubyDialsProducer.job,attempt: 1},log: old.log,comparison: old.comparison,uploads: old.hosted.uploads},records};checkRubyDialsControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified both stock Ruby Dials controls "+sha256(raw));
