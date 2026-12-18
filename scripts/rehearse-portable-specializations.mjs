/** @file Reinstall and run the real historical specialist packages without attributing them to the repaired release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {portableSpecializationParent,reinstallPortableSpecializations} from "./lib/repaired-portable-specialization-installs.mjs";
import {managedSpecializationParent,reinstallManagedSpecializations} from "./lib/repaired-managed-specialization-installs.mjs";
const [checkout,route,out,cohort="portable",...rest]=process.argv.slice(2);assert.ok(!rest.length&&checkout&&out&&["portable","managed"].includes(cohort)&&["ordinary-source","reviewed-ir"].includes(route));
const portable=cohort==="portable",pin=portable?portableSpecializationParent:managedSpecializationParent,reinstall=portable?reinstallPortableSpecializations:reinstallManagedSpecializations;
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/"+cohort+"-specializations.json",import.meta.url));assert.equal(sha256(raw),pin);
const parent=JSON.parse(raw),a=parent.hosted.uploads[route],facts=parent.routes.find(r=>r.route===route);
const installed=await withBoundedCandidateArchive({id: a.id,digest: a.digest,size_in_bytes: a.bytes},null,portable?205:180,root=>reinstall(cwd,root,facts));
const bytes=canonicalJson({scope: "historical-stock-"+cohort+"-specializations",candidate: corpusCandidate,route,parent: pin,upload: a.id,installed});
await writeFile(out,bytes,{flag: "wx"});console.log(route+" installer control: "+sha256(bytes));
