/** @file Recover two independently built sets of Workshop SDKs; this alone grants no installed or relocation credit. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {valuesProduct as product} from "./lib/successor-native-values.mjs";
import {workshopBuildFacts} from "./lib/successor-workshop-evidence.mjs";
import {workshopBuilder as lane} from "./lib/successor-workshop-sdk.mjs";

const [out,zip,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const {a,log,events}=singleSuccessorUpload(lane);
const build=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,root=>workshopBuildFacts(root,events));
const {rows,roots}=build,comparison=sha256(canonicalJson({product,verifier: lane.verifier,rows,roots}));
const origin={run: lane.run,job: lane.job,verifier: lane.verifier,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log),comparison};
const raw=canonicalJson({scope: "workshop-cold-builds-only",product,origin,build});
await writeFile(resolve(out),raw,{flag: "wx"});console.log("Six byte-identical SDK pairs, zero deployment credits:",sha256(raw));
