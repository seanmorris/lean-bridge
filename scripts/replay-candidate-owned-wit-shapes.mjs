/** @file Project field and callback evidence from the pinned first WIT installation; it still needs an independent second build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {ownedInstalledShapes} from "./lib/candidate-owned-installed-shapes.mjs";

const [bundle,file,...rest]=process.argv.slice(2);
assert.ok(bundle && file && !rest.length,"Expected: <verified first WIT bundle directory> <new compact receipt>");
const base=await readFile(new URL("../docs/evidence/candidate-226b7fe8/owned-wit-first.json",import.meta.url)),accepted=JSON.parse(base);
const parent=sha256(base);assert.equal(parent,"3004e935ef21f302a1489e7727164f19d321aec9561e6b798317ba370ce38f41");
assert.deepEqual(base,await readFile(join(bundle,"acceptance.json")));
const {hosted: h,producer: observed}=accepted;
assert.deepEqual([accepted.candidate,h.runId,h.job.id,h.artifact.id],[candidate,48199231377,147946938077,16236901079]);
const original=p=>execFileSync("git",["show",candidate+":"+p]);
const facts=await withBoundedCandidateArchive({size_in_bytes: h.artifact.bytes,digest: h.artifact.apiDigest},join(bundle,"artifact.zip"),256,async root=>{
	const dir=join(root,"owned-checked-record-managed-packaging"),raw=await readFile(join(dir,"wit.json"));
	return ownedInstalledShapes("wit",candidate,dir,[{raw,observed}],original);
});
const bytes=canonicalJson({parent,...facts});await writeFile(resolve(file),bytes,{flag: "wx"});console.log("Verified WIT installed sites: "+sha256(bytes));
