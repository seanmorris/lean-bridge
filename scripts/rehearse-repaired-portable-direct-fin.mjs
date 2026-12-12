/** @file Exercise current stock installers against a known original upload without claiming a repaired build. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {directFinRoutes} from "./lib/candidate-direct-fin.mjs";
import {directPortableInputs} from "./lib/candidate-direct-fin-portable.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {directFinParent,reinstallDirectFinRoute} from "./lib/repaired-portable-direct-fin.mjs";
const [checkout,route,out,...extra]=process.argv.slice(2);assert.ok(checkout&&directFinRoutes.includes(route)&&out&&!extra.length);
const cwd=await realpath(checkout);await directPortableInputs(cwd,true);
const prior=await readFile(new URL("../docs/evidence/candidate-226b7fe8/portable-direct-fin.json",import.meta.url));
assert.equal(sha256(prior),directFinParent);const r=JSON.parse(prior),a=r.hosted.uploads[route];
const runs=await withBoundedCandidateArchive({id: a.id,digest: a.zip,size_in_bytes: a.bytes},null,256,root=>reinstallDirectFinRoute(cwd,root,r.routes[route],false));
const bytes=canonicalJson({scope: "historical-stock-portable-direct-fin",parent: directFinParent,route,upload: a.id,runs});
await writeFile(out,bytes,{flag: "wx"});console.log(route+" installer control: "+sha256(bytes));
