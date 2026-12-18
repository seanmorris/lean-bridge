/** @file Test the refinement verifier against an independently replayed earlier npm release. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {npmRefinementPositions,readNpmRefinementSites} from "./lib/repaired-npm-refinement-sites.mjs";
const [suite,dest,...extra]=process.argv.slice(2);
const pins={"callback-subtype": "3ef94ab14315cba61710c132ee2c76558d51e61eb578148580ca553fbf2a0877","callback-checked-record": "8488bca2b757eae17aa64b5ee8949e78ab44df898f09db746f7ac4eae46f8444"};
assert.ok(dest&&!extra.length&&Object.hasOwn(pins,suite));
const raw=await readFile(new URL("../docs/evidence/successor-c601940/npm-"+suite+"-hosted.json",import.meta.url));assert.equal(sha256(raw),pins[suite]);
const r=JSON.parse(raw),a=JSON.parse(corpusApi("artifacts/"+r.hosted.upload));assert.deepEqual([a.id,a.workflow_run.id,a.expired,a.size_in_bytes,a.digest],[r.hosted.upload,r.hosted.run,false,r.hosted.bytes,r.hosted.digest]);
const refinements=await withBoundedCandidateArchive(a,null,100,folder=>readNpmRefinementSites(folder,r.named));
const positions=npmRefinementPositions({...r,refinements},false);assert.equal(positions.length,10);
await writeFile(dest,canonicalJson({scope: "historical-npm-refinement-control",suite,product: r.candidate,parent: pins[suite],refinements,positions}),{flag: "wx"});
console.log(suite+": 10 historical "+(suite==="callback-subtype"?"outer results":"refined fields")+"; no repaired release credit");
