/** @file Reconstruct both PHP worker authors with an immutable review; never infer it from a new ordinary build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {phpWorkerAuthorIdentities} from "./lib/candidate-php-worker-author.mjs";
import {phpWorkerArchive} from "./lib/candidate-php-worker-archive.mjs";
import {phpWorkerInterfaceSites,phpWorkerSources} from "./lib/candidate-php-worker-contract.mjs";
import {phpWorkerLane} from "./lib/candidate-php-worker-replay.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,mode,out,...extra]=process.argv.slice(2);assert.ok(checkout&&!extra.length&&(mode===undefined&&!out||mode==="--recover-review"&&out));
const p=await realpath(checkout),repo=fileURLToPath(new URL("..",import.meta.url)),git=(...args)=>execFileSync("git",["-C",p,...args]);
assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const raw=await readFile(join(repo,"docs/evidence/candidate-226b7fe8/php-workers.json"));assert.equal(sha256(raw),"a20e90490b67180c781f89b124e9a720699beb67f1410fc61c28aeaee05d6671");
const old=JSON.parse(raw),packs=old.trials[0].packs;assert.deepEqual(packs,old.trials[1].packs);assert.equal(packs.reviewed.review,packs.ordinary.review);
const get=f=>git("show","HEAD:"+f),pins=phpWorkerSources(get);
assert.deepEqual(pins,{...old.pins,"tests/helpers/native-effect-consumers.mjs": "3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285"});
for(const [f,h] of Object.entries(pins))assert.equal(sha256(await readFile(join(p,f))),h,f);
let review;
if(mode)
{
	const {uploads,pins: sealed,log}=callbackUploads(phpWorkerLane,k=>k==="control"?"Retain original test reports and installation comparisons":"Retain "+k.replace("-"," ")+" Composer handoff");
	assert.deepEqual(sealed,old.hosted.uploads);assert.equal(sha256(log),old.log);
	review=await withBoundedCandidateArchive(uploads["first-reviewed"],null,165,async root=>{
		assert.deepEqual(await phpWorkerArchive(root,"reviewed"),packs.reviewed);
		return readFile(join(root,"binding-ir.json"));
	});
}else review=await readFile(join(repo,"docs/evidence/package-repair-f3376a0/php-worker-review.json"));
assert.equal(sha256(review),packs.reviewed.review);assert.equal(review.toString(),canonicalJson(JSON.parse(review)));
const {inspectLeanProject}=await import(pathToFileURL(join(p,"src/analyze/lean-project.mjs")));
for(const route of ["ordinary","reviewed"])
{
	const identity=await phpWorkerAuthorIdentities(route,review,get,inspectLeanProject);assert.equal(identity.sourceTreeSha256,packs[route].tree);
	assert.equal(identity.reviewedSourceSha256,route==="ordinary"?null:packs.reviewed.review);
}
// Public sites are tied to the original compiled IR. The next run must check the actual compiler selection and installations again.
const selection=JSON.parse(get("tests/fixtures/php-host-tasks/lean-bridge.exports.json"));
assert.deepEqual(phpWorkerInterfaceSites(JSON.parse(review),{selection}),packs.reviewed.sites);
if(mode)await writeFile(resolve(out),review,{flag: "wx"});
console.log("Verified both PHP worker author trees, original installed.php and the pre-existing reviewed binding; no installed coverage claimed");
