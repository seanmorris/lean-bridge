/** @file Match actual corpus observations and fresh, component-only installs to their original position claims. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addDirectNpmSlices} from "./candidate-direct-npm-cells.mjs";
import {addNpmExportCells} from "./candidate-npm-export-positions.mjs";
import {corpusPackages} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const successorNpmLane={
	verifier: "42aaaeaf9c8af05f0e195d83246fc540f3407367"
	, artifactProduct: "c601940973e36c37c08b118f29538180f435b2ae"
	, run: 48923570644,job: 150468416310,only: "npm-corpus"
	, tag: "unified-npm-corpus",workflow: "candidate-npm-corpus.yml"
	, title: "Installed successor corpus in five npm hosts"
	, setup: ["Check out the immutable PR candidate separately","Install the candidate's pinned build and browser tools","Build the locked engine and shared Wasm runtime once"]
	, execution: "Run the unmodified candidate consumers twice in fresh directories"
	, uploadStep: "Retain only original handoffs, TAP and installed reports"
	, requireSuccess: true,maxMiB: 128
};
export const repairedNpmLane={...successorNpmLane,artifactProduct: workshopPackageProduct,tag: "repaired-npm-corpus",title: "Installed repaired corpus in five npm hosts",verifier: "0c6e63fa47691a4a35d55da2aa56d5b19dcdd387",run: 48961281323,job: 150590830066};
const hosts=["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"];
/**
 * Reuse the original frozen corpus and declaration checks on newly authenticated inputs.
 * The two records must describe the same package, runtime, caller and authoring route.
 *
 * @param r - Raw reports, strict installations and shipped declaration checks.
 * @param lane - Immutable producer (the old one is used for a diagnostic control only).
 */
export function npmCorpusClaims(r,lane=successorNpmLane)
{
	const base=r.documents["npm-direct-corpus"],read=k=>Buffer.from(canonicalJson(r.documents[k]));
	assert.deepEqual([base.candidate,base.verifier,base.hosted.runId,base.hosted.job.id,base.hosted.runAttempt],[lane.artifactProduct,lane.verifier,lane.run,lane.job,1]);
	assert.deepEqual(Object.keys(r.documents).sort(),["npm-direct-corpus","npm-export-positions","npm-report-callables","npm-report-records","npm-report-structured-callables","npm-strict-callbacks","npm-strict-records"]);
	assert.match(base.hosted.artifact.apiDigest,/^sha256:[a-f0-9]{64}$/u);
	const direct=Object.fromEntries(["npm-direct-corpus","npm-strict-records","npm-strict-callbacks"].map(k=>[k,sha256(read(k))]));
	const ledger={candidate: base.candidate,npmDirectCorpus: direct,npmExportPositions: {sha256: sha256(read("npm-export-positions"))}};
	const byHost=new Map(hosts.map(h=>[h,[]])),exact=new Map();
	addDirectNpmSlices(byHost,ledger,read);addNpmExportCells(exact,ledger,read);
	const ids=new Set(exact.keys());
	for(const [h,claims] of byHost)for(const {shape,position,path} of claims)ids.add([h,shape,path,position].join("/"));
	for(const [fixture,[pkg]] of Object.entries(corpusPackages))
	{
		const typed=fixture==="records"?r.documents["npm-strict-records"].routes:r.documents["npm-strict-callbacks"].results[fixture];
		for(const row of typed)
		{
			assert.equal(row.relocated,true);assert.deepEqual(row.resolved.direct,{[pkg]: "1.0.0"});
			const packages=row.resolved.packages,rt="@lean-bridge/runtime";assert.deepEqual(Object.keys(packages).sort(),[rt,pkg].sort());
			assert.deepEqual(packages[pkg].dependencies,{[rt]: packages[rt].version});
			assert.deepEqual([packages[pkg].archive,packages[rt].archive],[row.component,row.runtime]);
			for(const p of Object.values(packages))assert.match(p.files,/^[a-f0-9]{64}$/u);
		}
	}
	return [...ids].sort();
}
