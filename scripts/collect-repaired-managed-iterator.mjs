/** @file Collect the separately hosted NuGet or Maven reinstallation and its authenticated receipt. */
import assert from "node:assert/strict";
import {collectStockReplay} from "./lib/collect-repaired-stock-replay.mjs";

const [out,...rest]=process.argv.slice(2);assert.ok(out,"Provide one new receipt path.");
const jvm=rest[0]==="--maven";assert.deepEqual(rest,jvm?["--maven"]:[]);
const host=jvm?"jvm":"clr",manager=jvm?"Maven":"NuGet";
const verifier=jvm?"378d219e18dfeef0aeeb20eee4035039e9815d20":"648df7fbb6b74b96fa3c5ec7ebce1041f678cebb";
const spec={
	verifier,workflow: "candidate-"+host+"-immediate-replay.yml"
	, tag: "ci/vo1224-repaired-"+host+"-immediate-replay/",group: "receipt"
	, title: jvm?"Verify original Java and Kotlin synchronous iterator packages and all installed observations":"Reinstall both original NuGet packages and replay the C# callers"
	, steps: jvm?["Install downstream tools only","Verify and seed the offline third-party Maven repository","Inspect four archived Maven builds and reinstall Java and Kotlin applications","Retain only the checked receipt"]:[
		"Verify the SDK and the immutable inputs"
		, "Authenticate the four original builds and reinstall both C# callers"
		, "Retain only the checked receipt"
	]
	, uploads: {receipt: [host+"-immediate-verified-",2]}
};
const digest=await collectStockReplay(out,{
	spec
	, ids: jvm?{run: 49196183862,job: 151342593047}:{run: 49194213346,job: 151336247535}
	, markers: ["ordinary-source","reviewed-ir"].map(r=>"Verified and reinstalled the "+r+" "+manager+" Dials.")
	, finish: "Verified "+manager+" Dials receipt: ",file: host+"-immediate.json"
	, producer: jvm?["eac9b9fed7619b1d4544a910d43c401c046c110e",49195447006,151340191720]:["d84f4241b6b04b4ba3653485ebce33f13a347dec",49193651278,151334438597]});
console.log("Verified independent iterator receipt",digest);
