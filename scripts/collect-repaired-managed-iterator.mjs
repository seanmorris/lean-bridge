/** @file Collect the separately hosted NuGet or Maven reinstallation and its authenticated receipt. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {assertTrialNames} from "./lib/candidate-trial-handoff.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [out,...rest]=process.argv.slice(2);assert.ok(out,"Provide one new receipt path.");
const jvm=rest[0]==="--maven";assert.deepEqual(rest,jvm?["--maven"]:[]);
const host=jvm?"jvm":"clr",manager=jvm?"Maven":"NuGet";
const verifier=jvm?"378d219e18dfeef0aeeb20eee4035039e9815d20":"648df7fbb6b74b96fa3c5ec7ebce1041f678cebb";
const origin=fetchCandidateTrialOrigin({
	verifier,workflow: "candidate-"+host+"-immediate-replay.yml"
	, tag: "ci/vo1224-repaired-"+host+"-immediate-replay/",group: "receipt"
	, title: jvm?"Verify original Java and Kotlin synchronous iterator packages and all installed observations":"Reinstall both original NuGet packages and replay the C# callers"
	, steps: jvm?["Install downstream tools only","Verify and seed the offline third-party Maven repository","Inspect four archived Maven builds and reinstall Java and Kotlin applications","Retain only the checked receipt"]:[
		"Verify the SDK and the immutable inputs"
		, "Authenticate the four original builds and reinstall both C# callers"
		, "Retain only the checked receipt"
	]
	, uploads: {receipt: [host+"-immediate-verified-",2]}
	, checkOrder: events=>{
		const prefix="Verified "+manager+" Dials receipt: ",notes=events.filter(s=>s.startsWith(prefix));
		assert.equal(notes.length,1);const digest=notes[0].slice(prefix.length);assert.match(digest,/^[a-f0-9]{64}$/u);
		const routes=["ordinary-source","reviewed-ir"].map(r=>"Verified and reinstalled the "+r+" "+manager+" Dials.");
		assert.deepEqual(events.filter(e=>routes.includes(e)||e.startsWith(prefix)),[...routes,notes[0]]);
		return {series: {receipt: [digest]},comparison: digest};
	}
},jvm?{run:49196183862,job:151342593047}:{run:49194213346,job:151336247535});
const a=origin.uploads.receipt;
await withBoundedCandidateArchive(a,null,2,async dir=>{
	const file=host+"-immediate.json";await assertTrialNames(dir,[file]);const raw=await readFile(join(dir,file)),result=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(result));assert.equal(sha256(raw),origin.comparison);
	assert.deepEqual([result.candidate,result.verifier,result.hosted.run,result.hosted.job],jvm?[
		workshopPackageProduct,"eac9b9fed7619b1d4544a910d43c401c046c110e",49195447006,151340191720
	]:[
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
