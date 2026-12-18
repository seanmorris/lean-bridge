/** @file Retrieve the original Tariff downstream observations without rerunning the producer. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {tariffLane as lane,replayTariffUpload,verifiedTariffPositions} from "./lib/successor-tariff-upload.mjs";

const [out,zip,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const {a,log,events}=singleSuccessorUpload(lane),checked=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,root=>replayTariffUpload(root,events));
const receipt={...checked,hosted: {run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)}};
const ids=await verifiedTariffPositions(receipt);await writeFile(resolve(out),canonicalJson(receipt),{flag: "wx"});
console.log("Verified",ids.length,"installed Tariff positions");
