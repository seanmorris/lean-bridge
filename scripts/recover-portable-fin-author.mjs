/** @file Recover the separately submitted Fin author contract from the authenticated historical wheel/gem/crate handoff. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {finReplayLane} from "./lib/candidate-fin-replay-lanes.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
const [suite,out,saved,...extra]=process.argv.slice(2),lane=finReplayLane(suite);assert.ok(out&&!extra.length);
const pins={"language-fin": "c95c4f6118007781d02cb9a9407257033fb1ecd8b24c7fab3838ab41387dacaf","option-fin": "0d6ab1d3b12d4aa7a325f8513a1153eff0d5cc0ad423ac9bf4d820d5eabc86cf"};
const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/"+suite+".json",import.meta.url));assert.equal(sha256(raw),pins[suite]);
const record=JSON.parse(raw),{hosted,verifier}=record,a=hosted.uploads.reviewed,route=record.routes.find(r=>r.route==="reviewed");
assert.deepEqual([record.candidate,verifier,hosted.run,hosted.job,hosted.attempt,hosted.conclusion],[corpusCandidate,lane.verifier,lane.run,lane.job,1,"success"]);
const upload=JSON.parse(corpusApi("artifacts/"+a.id));
assert.deepEqual([upload.name,upload.workflow_run.id,upload.workflow_run.head_sha,upload.id,upload.digest,upload.size_in_bytes,upload.expired],
	["candidate-"+suite+"-reviewed-"+corpusCandidate+"-"+verifier,lane.run,verifier,a.id,a.digest,a.bytes,false]);
const review=await withBoundedCandidateArchive(upload,saved,205,async root=>{
	const bytes=await readFile(join(root,"api.binding-ir.json")),modelBytes=await readFile(join(root,"model.json")),model=JSON.parse(modelBytes);
	assert.deepEqual([sha256(bytes),sha256(modelBytes),hashBindingIr(model.bindingIr),model.sourceIdentity.sourceTreeSha256],[lane.reviewSha,route.model,route.binding,lane.trees.reviewed]);
	assert.equal(model.sourceIdentity.reviewedBindingIr.sourceSha256,lane.reviewSha);
	assert.equal(model.sourceIdentity.reviewedBindingIr.source,bytes.toString());
	assert.equal(canonicalJson(JSON.parse(bytes)),bytes.toString());assert.deepEqual(lane.contract(JSON.parse(bytes)),route.contract);return bytes;
});
await writeFile(out,review,{flag: "wx"});console.log(suite,upload.id,review.length,sha256(review));
