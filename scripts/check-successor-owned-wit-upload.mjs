/** @file Accept the single original hosted Wasmtime ownership upload only after every retained byte replays. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {ownedProduct} from "./lib/successor-wit-owned.mjs";
import {ownedWitLane,ownedWitOrigin,replayOwnedWitUpload,verifiedOwnedWitPositions} from "./lib/successor-owned-wit-upload.mjs";

const [out,saved,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length,"Expected a new receipt path and optionally the original ZIP");
const lane={...ownedWitLane,...ownedWitOrigin},{a,events,log}=singleSuccessorUpload(lane);
const read=p=>execFileSync("git",["show",ownedProduct+":"+p]);
const observation=await withBoundedCandidateArchive(a,saved,lane.maxMiB,root=>replayOwnedWitUpload(root,events,lane.verifier,read));
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const result={scope: "successor-stock-owned-wit",hosted,...observation};await verifiedOwnedWitPositions(result);
await writeFile(out,canonicalJson(result),{flag: "wx"});console.log("Verified 24 installed WIT deployment positions across four SDKs and both independent builds");
