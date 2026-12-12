/** @file Default-argument installation needs the intended SDK, not identical bytes at the old prefix. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkDefaultsMove,defaultsProduct,defaultsHarness,defaultsProfiles,defaultsSources,defaultsTrees} from "../scripts/lib/successor-native-defaults.mjs";
import {defaultsPositions,defaultsLane,verifiedDefaultsPositions} from "../scripts/lib/successor-native-defaults-upload.mjs";
import {optionalParameterMatrixCases} from "./helpers/optional-parameter-matrix.mjs";

const fixture=(kind,route,profile)=>{
	const wit=profile==="wit-wasi",stem=(wit?"optionalparameters":"defaults")+"-1.0.0-"+profile,binary=sha256("unchanged app");
	const libs=["libcomponent_01234567890123456789.so","libdefaults.so","liblean_bridge_native.so","libleanshared.so",...(wit?["libdefaults_wasmtime.so","libwasmtime.so"]:profile==="c"?["libdefaults_gmp.so","libgmp.so.10"]:[])];
	const providers=Object.fromEntries(libs.map(n=>[n,sha256(n)])),stdout=sha256("optional-parameter-"+profile+":"+(profile==="c"?22:21)+"\n");
	const stage=prefix=>({binary,stdout,providers: Object.fromEntries(libs.map(n=>[n,{file: prefix+"/"+stem+"/lib/"+n,sha256: providers[n]}]))});
	return {
		profile,stem,binary,providers,route
		, deployment: {installed: stage(profile),moved: stage(profile+"-relocated"),reoccupied: stage(profile+"-relocated")}
		, tree: defaultsTrees[kind][route],caller: defaultsSources[profile]
		, archive: {sha256: sha256(profile+route),bytes: 100,path: "archives/"+stem+".tar.gz"}
		, ...Object.fromEntries(["model","binding","receipt","runtime","manifest","header","report"].map(n=>[n,sha256(kind+route+n)]))
		, summary: {lane: kind,route,producerCommit: defaultsProduct,profiles: defaultsProfiles(kind),cases: optionalParameterMatrixCases,...wit?{checks: 23,executions: 2}:{checks: 43,rejections: 4,executions: 4}}};
};
const rows=()=>["native","wit"].flatMap(k=>["ordinary","reviewed"].flatMap(r=>defaultsProfiles(k).map(h=>fixture(k,r,h))));

test("optional-argument evidence binds every host-specific provider, unchanged app and original runtime output",()=>{
	assert.throws(()=>defaultsProfiles("javascript"));
	for(const row of rows())
	{
		checkDefaultsMove(row);
		for(const mutate of [r=>{r.deployment.reoccupied=r.deployment.installed;},r=>{r.deployment.moved.binary=sha256("relinked");},r=>{delete r.providers["libdefaults.so"];},r=>{r.deployment.installed.stdout=sha256("ok");}])
		{const bad=structuredClone(row);mutate(bad);assert.throws(()=>checkDefaultsMove(bad));}
	}
});

test("optional-argument receipts cannot substitute author routes, tests or verification outcomes",()=>{
	const tapKeys=["native/ordinary","native/reviewed","wit/ordinary","wit/reviewed"],data={
		product: defaultsProduct,harness: defaultsHarness
		, verifier: defaultsLane.verifier
		, tests: {native: "dfdad8a0ee5e743cd4997d332db166f62232b52ccad49f4542105905ec1ecc96",wit: "5bc03c0530803df049f9156cfc89b19126682c55653fe88198941a812a8de7c9"}
		, taps: Object.fromEntries(tapKeys.map(k=>[k,sha256(k)]))
		, rows: rows()};
	const hosted={run: defaultsLane.run,job: defaultsLane.job,attempt: 1,upload: 1,bytes: 42,digest: "sha256:"+sha256("zip"),log: sha256("log")};
	const receipt={...data,scope: "successor-installed-native-defaults",comparison: sha256(canonicalJson(data)),hosted,positions: defaultsPositions(data.rows)};
	assert.equal(verifiedDefaultsPositions(receipt).length,6);assert.ok(receipt.positions.every(p=>p.endsWith("/signature")));
	for(const mutate of [rr=>rr.pop(),rr=>{rr[0]=rr[1];},rr=>{rr[0].summary.rejections=0;},rr=>{rr[2].caller=rr[3].caller;},rr=>{rr[0].report=rr[4].report;},rr=>{rr[5].tree=rr[4].tree;}])
	{const rr=structuredClone(data.rows);mutate(rr);assert.throws(()=>defaultsPositions(rr));}
	for(const mutate of [r=>{r.tests.native=r.tests.wit;},r=>{r.hosted.attempt=2;},r=>{delete r.taps["wit/ordinary"];},r=>{r.positions.pop();},r=>{r.comparison=sha256("other");}])
	{const r=structuredClone(receipt);mutate(r);assert.throws(()=>verifiedDefaultsPositions(r));}
});
