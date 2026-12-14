/** @file Collect the separately hosted reinstallation, not an archive or log from the build job. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {assertTrialNames} from "./lib/candidate-trial-handoff.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [out,...rest]=process.argv.slice(2);assert.ok(out&&rest.length===0,"Provide one new receipt path.");
const verifier="648df7fbb6b74b96fa3c5ec7ebce1041f678cebb";
const origin=fetchCandidateTrialOrigin({
	verifier,workflow: "candidate-clr-immediate-replay.yml"
	, tag: "ci/vo1224-repaired-clr-immediate-replay/",group: "receipt"
	, title: "Reinstall both original NuGet packages and replay the C# callers"
	, steps: [
		"Verify the SDK and the immutable inputs"
		, "Authenticate the four original builds and reinstall both C# callers"
		, "Retain only the checked receipt"
	]
	, uploads: {receipt: ["clr-immediate-verified-",2]}
	, checkOrder: events=>{
		const prefix="Verified NuGet Dials receipt: ",notes=events.filter(s=>s.startsWith(prefix));
		assert.equal(notes.length,1);const digest=notes[0].slice(prefix.length);assert.match(digest,/^[a-f0-9]{64}$/u);
		const routes=["ordinary-source","reviewed-ir"].map(r=>"Verified and reinstalled the "+r+" NuGet Dials.");
		assert.deepEqual(events.filter(e=>routes.includes(e)||e.startsWith(prefix)),[...routes,notes[0]]);
		return {series: {receipt: [digest]},comparison: digest};
	}
},{run: 49194213346,job: 151336247535});
const a=origin.uploads.receipt;
await withBoundedCandidateArchive(a,null,2,async dir=>{
	await assertTrialNames(dir,["clr-immediate.json"]);const raw=await readFile(join(dir,"clr-immediate.json")),result=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(result));assert.equal(sha256(raw),origin.comparison);
	assert.deepEqual([result.candidate,result.verifier,result.hosted.run,result.hosted.job],[
		workshopPackageProduct,"d84f4241b6b04b4ba3653485ebce33f13a347dec"
		, 49193651278,151334438597
	]);
	const replay={
		...origin.hosted,verifier,log: origin.log,receipt: sha256(raw)
		, upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}
	};
	await writeFile(out,canonicalJson({result,replay}),{flag: "wx"});
	console.log("Verified independent iterator receipt",sha256(canonicalJson({result,replay})));
});
