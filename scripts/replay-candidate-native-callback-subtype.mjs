/** @file Independently bind both C/C++ executions and exact package sets to the immutable candidate and original hosted job. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {subtypeProduct} from "./lib/successor-native-subtype.mjs";
import {checkBuildMarker,checkSecondReceipt,checkStockSubtypeObservations,stockSubtypePositions,subtypeOrigin} from "./lib/successor-subtype-upload.mjs";
import {nativeSubtypeControl,repairedNativeSubtypeInputs,repairedNativeSubtypeCalls} from "./lib/repaired-native-subtype-controls.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {nativeSubtypeInputs,nativeSubtypeTitle as title,profiles,routes,checkNativeSubtypeHandoff} from "./lib/candidate-native-callback-subtype.mjs";

const [checkout,runId,jobId,out,mode,...rest]=process.argv.slice(2);
assert.ok(checkout&&out&&!rest.length&&[undefined,"--successor","--repair"].includes(mode));const repair=mode==="--repair";
assert.ok([runId,jobId].every(v=>/^[1-9]\d*$/u.test(v)&&Number.isSafeInteger(Number(v))));
if(!repair)assert.deepEqual([Number(runId),Number(jobId)],mode?[subtypeOrigin.run,subtypeOrigin.job]:[48256265884,148138640041],"Wrong native Subtype source run");
const candidate=repair?workshopPackageProduct:mode?subtypeProduct:corpusCandidate,verifier=repair?"e4ecf5a8fa7704b0bc707603bd052027c7bd557f":mode?subtypeOrigin.verifier:"78799d418ec1fe7a985361f31006404a8f9c6193",hash=v=>sha256(canonicalJson(v));
const source=await nativeSubtypeInputs(await realpath(checkout),candidate),{authors,inputs,contract}=source;
const historical=repair?await nativeSubtypeControl():null;if(repair)repairedNativeSubtypeInputs(historical,source);
assert.equal(hash(inputs),repair?"5fbf48ebf4c22923ad25b124ec5b8db5aea97a70ec53ea16367f21d9908b6fda":mode?"00d46b204f5235e131d48a3f3587c12dfc0bbd5d8283af7846111021ed5ea48f":"9114e8bf9babe4ea76c2140854373f33f7aeef428f91a599400e2b62d9483246");
assert.deepEqual(routes.map(r=>authors[r].tree),["494371166b151afb8ec0d179357675da358fb0b1708872c8c78bc7f20fe695f6","64b3f7d23802e5ace3e3cd4a14afbcac41fd7656b12a2cd184f476864bc1aac3"]);
const lane={
	run: Number(runId)
	, job: Number(jobId)
	, verifier
	, tag: repair?"repaired-native-subtype":mode?"unified-native-subtype":"native-callback-subtype"
	, artifactStem: "native-callback-subtype"
	, artifactProduct: candidate
	, workflow: "candidate-native-callback-subtype.yml"
	, title: "Installed C11 and C++20 callback Subtypes"
	, setup: ["Check out the verifier","Check out the immutable candidate","Install pinned Lean and inspect both native author inputs"]
	, execution: "Run both independent builds and both relocated native callers"
};
const {uploads,pins,events,log}=callbackUploads(lane,key=>key==="control"?"Retain the native comparison, original callers and relocation logs":"Retain "+key.replace("-"," ")+" native package set");
const {nativeArtifactPaths}=await source.load("src/build/native-artifacts.mjs"),checker=await source.load("tests/helpers/callback-subtype-native-ci.mjs");
const {c,observations,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(c));assert.deepEqual(c,{schemaVersion: 1,candidate,verifier,authors,inputs,contract,trials: c.trials});
	assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(c.trials[0].packs,c.trials[1].packs);
	assert.notEqual(c.trials[0].packs.ordinary.receipt,c.trials[0].packs.reviewed.receipt);
	const expected=["comparison.json"],observations={},order=[],roots=new Set();
	for(const t of c.trials)
	{
		const p=t.pass+"/",tap=await read(p+"run.tap"),report=JSON.parse(await read(p+"report.json")),retained=JSON.parse(await read(p+"retained-packages.json"));
		assert.deepEqual([sha256(tap),hash(report),hash(retained)],[t.tap,t.report,t.retained]);checkCorpusTap(tap.toString(),title);
		checker.callbackSubtypeNativeVerification("native",candidate,tap.toString(),report);assert.deepEqual(report.reports.map(o=>[o.route,o.profile]),routes.flatMap(r=>profiles.map(h=>[r,h])));
		assert.deepEqual(Object.keys(retained),["routes","schemaVersion"]);assert.equal(retained.schemaVersion,1);assert.deepEqual(retained.routes.map(r=>r.route),routes);
		expected.push(...["run.tap","report.json","retained-packages.json"].map(n=>p+n));order.push("Native callback Subtype "+t.pass+" started");
		const traces={};for(const route of routes)
		{
			if(mode)
			{
				const markerPath=p+"cache-"+route+".json";expected.push(markerPath);
				checkBuildMarker(JSON.parse(await read(markerPath)),t.cache[route],t.packs[route].receipt,roots);
			}
			traces[route]={};for(const h of profiles)
			{
				const pre=p+route+"-"+h,tf=pre+"-trace.json",cf=pre+"-caller."+h;expected.push(tf,cf);
				const bytes=await read(tf),caller=await read(cf);assert.equal(caller.toString(),source.callerBytes(source.review,h));traces[route][h]=JSON.parse(bytes);
				assert.deepEqual(t.traces[route+"/"+h],{source: sha256(caller),trace: sha256(bytes)});
			}
			order.push(t.pass+" "+route+" native subtype packages "+hash(t.packs[route]));
		}
		observations[t.pass]={report,retained,traces};
	}
	const comparison=sha256(raw);order.push("Native callback Subtype verified "+comparison);
	assert.deepEqual(events.filter(e=>/^Native callback Subtype (first started|second started|verified )|^(first|second) (ordinary|reviewed) native subtype packages /u.test(e)),order);
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());return {c,observations,comparison};
});
/**
 * Verify one pass's public callers, package contents and retained inventory.
 *
 * @param root - Verified original archive directory.
 * @param t - First or second build observations.
 * @param route - Ordinary or independently reviewed author.
 */
async function checkPass(root,t,route)
{
	const o=observations[t.pass],actual=await checkNativeSubtypeHandoff(root,source,route,o.report,o.traces[route]);assert.deepEqual(actual,t.packs[route]);
	if(repair)repairedNativeSubtypeCalls(historical,t.pass,route,actual,o.traces[route]);
	const ars=profiles.map(h=>actual.packs[h].archive),files=["package-set-receipt.json","package-set-receipt.json.sha256",...ars.map(a=>a.path)].sort();
	assert.deepEqual(o.retained.routes.find(r=>r.route===route),{route,path: "evidence/"+route+"/handoff",receiptSha256: actual.receipt,archives: 2,archiveBytes: ars.reduce((n,a)=>n+a.bytes,0),files});
	console.log("Replayed installed native Subtype "+t.pass+"-"+route+" "+actual.receipt);
}
for(const route of routes)
{
	if(!mode)
	{
		for(const t of c.trials)await withBoundedCandidateArchive(uploads[t.pass+"-"+route],null,220,root=>checkPass(root,t,route));
		continue;
	}
	const [first,second]=c.trials;
	await withBoundedCandidateArchive(uploads["first-"+route],null,220,async root=>{
		await checkPass(root,first,route);
		await withBoundedCandidateArchive(uploads["second-"+route],null,1,secondRoot=>checkSecondReceipt(root,secondRoot,second.packs[route].receipt));
		await checkPass(root,second,route);
	});
}
source.clean();const positions=profiles.flatMap(h=>["ordinary-source","reviewed-ir"].flatMap(r=>contract.positions.map(p=>[h,contract.shape,r,p].join("/")))).sort();
const raw=canonicalJson({...c,scope: repair?"repaired-stock-c-family-callback-subtypes":mode?"successor-stock-c-family-callback-subtypes":"installed-c-family-callback-subtypes",comparison,hosted: {run: Number(runId),job: Number(jobId),attempt: 1,uploads: pins},log: sha256(log),observations,...(mode?{observedPositions: positions}:{})});
if(repair)assert.deepEqual(checkStockSubtypeObservations(JSON.parse(raw)),stockSubtypePositions(historical));else if(mode)stockSubtypePositions(JSON.parse(raw));
await writeFile(out,raw,{flag: "wx"});console.log("Verified native Subtype receipt "+sha256(raw));
