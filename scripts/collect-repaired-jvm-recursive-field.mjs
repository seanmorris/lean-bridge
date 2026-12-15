/** @file Collect JVM recursive field observations from the repaired packages. */
import assert from "node:assert/strict";
import {collectStockReplay} from "./lib/collect-repaired-stock-replay.mjs";
const [out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const spec={
	verifier: "831e043d38ca633805d62d35b110188ba3fc989e"
	, workflow: "candidate-jvm-recursive-field-replay.yml"
	, tag: "ci/vo1224-repaired-jvm-recursive-field-replay/"
	, title: "Verify original Java and Kotlin recursive record-field packages and all installed observations"
	, steps: ["Install downstream tools only","Verify the offline third-party Maven repository","Inspect four archived Maven builds and reinstall Java and Kotlin applications","Retain only the checked receipt"]
	, uploads: {receipt: ["jvm-recursive-field-verified-",2]}};
const digest=await collectStockReplay(out,{
	spec,ids: {run: 49198158121,job: 151349054649}
	, markers: ["ordinary-source","reviewed-ir"].map(r=>"Verified all "+r+" builds and reinstalled both public recursive-field callers.")
	, finish: "Verified Maven recursive field receipt: "
	, file: "jvm-recursive-field.json"
	, producer: ["f2f6a69c109d4bfc821310b274df8ea504b9b942",49197146192,151345732370]});
console.log("Verified independent recursive-field receipt",digest);
