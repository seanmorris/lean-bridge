/** @file Verify a pinned Gauge or two-package host worker execution without executing the downloaded programs. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {hostLanes,replayNativeHost,verifiedNativeHost} from "./lib/successor-native-host-uploads.mjs";

const [name,out,zip,...extra]=process.argv.slice(2);assert.ok(Object.hasOwn(hostLanes,name)&&out&&!extra.length,"Expected host suite, new receipt path, and optionally the original ZIP");
const lane=hostLanes[name],{a,events,log}=singleSuccessorUpload(lane);
const data=await withBoundedCandidateArchive(a,zip&&resolve(zip),lane.maxMiB,root=>replayNativeHost(root,name,events));
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const result={scope: "successor-installed-"+name,hosted,...data};const ids=verifiedNativeHost(result,name);
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log("Verified",ids.length,name,"installed positions");
