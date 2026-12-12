/** @file Authenticate the two original compiler reports; no target backend or installed host ran. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {validateElaboratedMetadata} from "../src/analyze/elaborated-metadata.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {closeDirectProofErasureMatrix} from "../tests/helpers/direct-proof-erasure-matrix.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {proofAuditPath} from "./lib/candidate-proof-refusals.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {controlNames,inspectProofControl,moduleName,proofControlReview,proofHash,proofProduct} from "./lib/successor-proof-control.mjs";

const [out,zip,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const lane={
	verifier: "035b5ca74ade99f8621c50f99dd3e9e51b75ef02"
	, run: 48923188734,job: 150467135697,artifactProduct: proofProduct
	, only: "proof-control",tag: "unified-proof-control"
	, workflow: "successor-proof-control.yml"
	, title: "Fresh Lean on ordinary and reviewed proof results"
	, setup: ["Install pinned compiler and locked dependencies"]
	, execution: "Request a proof-valued runtime export on both author routes"
	, uploadStep: "Retain the original compiler reports"
	, requireSuccess: true,maxMiB: 1
};
const {a,log,events}=singleSuccessorUpload(lane),cwd=fileURLToPath(new URL("..",import.meta.url));
const blob=p=>execFileSync("git",["show",proofProduct+":"+p],{cwd,maxBuffer: 32<<20});
const routes=await withBoundedCandidateArchive(a,zip&&resolve(zip),1,async root=>{
	assert.deepEqual(await nativeArtifactPaths(root),["ordinary.json","reviewed.json"]);
	const reports={};
	for(const route of ["ordinary","reviewed"])
	{
		const raw=await readFile(join(root,route+".json")),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));
		const e=r.elaboration;validateElaboratedMetadata(e.metadata,e.request);
		assert.equal(e.extractorSha256,sha256(blob("src/analyze/NativeExports.lean")));
		assert.equal(e.request.metadata.toolchain,"leanprover/lean4:v4.32.2");
		const config={schemaVersion: 1,modules: [moduleName],...route==="ordinary"?{exports: controlNames}:{}};
		const expected=Object.fromEntries(["DirectProofErasure.lean","lakefile.toml","lean-toolchain","LICENSE","package.json"].map(f=>[f,sha256(blob("tests/fixtures/onboarding/direct-proof-erasure/"+f))]));
		expected["lean-bridge.exports.json"]=proofHash(config);if(route==="reviewed")expected["api.binding-ir.json"]=proofHash(proofControlReview());
		assert.deepEqual(Object.fromEntries(r.inputs.map(i=>[i.path,i.sha256])),expected);assert.equal(r.inputs.length,Object.keys(expected).length);
		assert.deepEqual(e.request.metadata.modules.map(m=>[m.name,m.sourceSha256]),[[moduleName,expected[moduleName+".lean"]]]);
		reports[route]=r;
	}
	return reports;
});
const positions=inspectProofControl(routes);
const audit=closeDirectProofErasureMatrix(JSON.parse(blob(proofAuditPath)));
assert.deepEqual(audit.dispositions.filter(d=>d.disposition==="explicit-refusal").map(d=>d.cell).sort(),positions);
const compiler="Lean (version 4.32.2, x86_64-unknown-linux-gnu, commit f3b06c705e6c85f5314019d5d3baab0fec5b580c, Release)";
assert.deepEqual(events.filter(s=>s.startsWith("Proof control ")||s.startsWith("Compiler-only dispositions:")),[
	"Proof control "+proofProduct+" "+compiler
	, "Proof control reports "+proofHash(routes.ordinary)+" "+proofHash(routes.reviewed)
	, "Compiler-only dispositions: 34 ; installed calls: 0"]);
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
await writeFile(resolve(out),canonicalJson({scope: "successor-compiler-control-no-installed-calls",product: proofProduct,verifier: lane.verifier,hosted,compiler,positions,routes}),{flag: "wx"});
console.log("Verified both compiler routes and",positions.length,"compiler-only dispositions; zero installed calls");
