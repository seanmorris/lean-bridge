/** @file Projection-only controls, never release evidence. */
import assert from "node:assert/strict";
import test from "node:test";
import {signatureClaims} from "../scripts/lib/successor-npm-signature-claims.mjs";
import {dependentOutcome as observation,dependentPackage as pkg,dependentPaths,engines} from "../scripts/lib/candidate-dependent-contract.mjs";
import {successorNpmProduct as candidate} from "../scripts/lib/candidate-npm-corpus.mjs";
import {npmSignatureProducer as verifier} from "../scripts/lib/successor-npm-signature-origin.mjs";

const digest=i=>String(i).repeat(64);
/** A synthetic direct-bound transcript for isolated projection and mutation tests only. */
function control()
{
	const rt="@lean-bridge/runtime",suite="direct-dependent",runtime=digest(2),declarations=digest(3);
	const rows=dependentPaths.map((route,i)=>{
		const component=digest(i),receipt=digest(4+i),resolved={direct: {[pkg]: "1.0.0"},packages: {[pkg]: {archive: component,dependencies: {[rt]: "v"}},[rt]: {archive: runtime,version: "v"}}};
		const react={direct: {...resolved.direct,react: "r","react-dom": "r"},packages: {...resolved.packages,react: {},"react-dom": {dependencies: {scheduler: "s"}},scheduler: {}}};
		const host=(g,phases)=>({resolved: g,phases,engines: Object.fromEntries(engines.map(e=>[e,"1.0"]))});
		return {
			route,positions: ["signature"],receipt,component,runtime,declarations
			, binding: digest(6),sourceTree: digest(7),ir: digest(8)
			, wasm: digest(9),core: digest(2),runtimeIdentity: digest(2)
			, contract: {boundParameter: 0,finParameter: 1}
			, node: {observation,relocated: true,resolved}
			, typed: {component,runtime,receiptSha256: receipt,declarationsSha256: declarations,result: observation,sourceSha256: digest(7),emittedSha256: digest(8),relocated: true,resolved}
			, browsers: {"browser-javascript": host(resolved,9),"browser-worker": host(resolved,12),"browser-react": host(react,30)}
		};
	});
	return {candidate,verifier,suite,scope: "installed-by-name-npm-"+suite,hosted: {run: 1,job: 2,upload: 3,bytes: 4,attempt: 1,suiteConclusion: "success",digest: "sha256:"+digest(1)},log: digest(2),comparison: digest(3),rows};
}
test("one live bound counts as ten signature cases, not ten Fin callbacks",()=>{
	const ids=signatureClaims(control());
	assert.equal(ids.length,10);assert.ok(ids.every(k=>k.endsWith("/signature")&&k.includes("/dependent/")));
});
test("wrong product, manual runtime wiring, missing browser phases or weaker caller do not qualify",()=>{
	for(const change of [
		r=>{r.candidate="other";}
		, r=>{r.rows[0].node.resolved.direct["@lean-bridge/runtime"]="v";}
		, r=>{r.rows[1].browsers["browser-react"].resolved.direct.scheduler="s";}
		, r=>{r.rows[0].browsers["browser-worker"].phases--;}
		, r=>{r.rows[1].typed.result={refused: []};}
		, r=>{r.rows[1].positions.push("field");}
		, r=>{r.rows.pop();}
	]) {
		const report=control();change(report);assert.throws(()=>signatureClaims(report));
	}
});
