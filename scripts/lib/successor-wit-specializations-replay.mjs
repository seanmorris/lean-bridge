/** @file Reconstruct both original Wasmtime installs from the retained compiler models, SDK bytes, trials and hosted log. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {liveProduct,liveHarness} from "./successor-dependent-sdks.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkRecursiveWitBuilds} from "./repaired-recursive-wit-builds.mjs";
import {defaultsLane} from "./successor-native-defaults-upload.mjs";
import {inspectWitSpecialPackage,checkWitSpecialTrial,witSpecialPositions,witSpecialTrees} from "./successor-wit-specializations.mjs";
import {inspectWitFin,checkFinWitTrial,finWitPositions} from "./successor-wit-fin.mjs";
import {witFinTrees} from "./candidate-wit-direct-fin.mjs";
import {witContainerFields} from "./successor-wit-container-fields.mjs";
import {directSubtypeWitSuite} from "./successor-wit-direct-subtype.mjs";
import {finFieldWitSuite} from "./successor-wit-fin-field.mjs";
import {witCheckedCallbackSuite} from "./successor-wit-checked-callbacks.mjs";
import {witFinRepliesSuite} from "./successor-wit-fin-replies.mjs";
import {witRecursiveFieldSuite} from "./successor-wit-recursive-field.mjs";

const hash=v=>sha256(canonicalJson(v)),scope="successor-installed-wit-specializations";
export const witSpecialLane={...defaultsLane,verifier: "89c5ce377deb6bc34b2ce055d6042c8640ab776b",run: 48908016519,job: 150415874943,tag: "unified-specialized-wit",only: "specialized-wit",title: "Closed specializations in Wasmtime",execution: "Build both author routes twice and exercise the installed consumers after relocation",maxMiB: 180};
export const witFinLane={...witSpecialLane,verifier: "a560487630823378f8a77bf8dfcd19fade1bad28",run: 48911175162,job: 150426638598,tag: "unified-fixed-fin-wit",only: "fixed-fin-wit",title: "Fixed Fin bounds in Wasmtime"};
const finSuite={scope: "successor-stock-wit-fixed-fin",label: "Fixed Fin WIT",trees: witFinTrees,inspect: inspectWitFin,check: checkFinWitTrial,positions: finWitPositions};
const specialSuite={scope,label: "Specialized WIT",trees: witSpecialTrees,inspect: inspectWitSpecialPackage,check: checkWitSpecialTrial,positions: witSpecialPositions};
/**
 * Restore all original per-build facts, keeping the independently compiled host executables distinct.
 *
 * @param root - Verified original Actions ZIP contents.
 * @param events - Original ordered hosted job messages.
 * @param lane - Original producer identity.
 * @param suite - Independent contract selected by the checker.
 */
export async function replayWitSpecialUpload(root,events,lane,suite=specialSuite)
{
	const rows=[],order=[],inventory=["comparison.json"],repair=lane.artifactProduct===workshopPackageProduct;
	const raw=await readFile(join(root,"comparison.json")),captures=repair?JSON.parse(raw).captures:undefined;
	for(const route of Object.keys(suite.trees))
	{
		let first;const trials=[];
		for(const pass of ["first","second"])
		{
			const dir=join(route,pass),folder=join(root,dir),row=await suite.inspect(folder,route,join(root,route,"first/handoff"));
			const raw=await readFile(join(folder,"trial.json")),trial=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(trial));
			suite.check(trial,row.providers,route);trials.push(trial);const prefix=suite.label+" "+route+" "+pass+" ";
			order.push(prefix+"started "+trial.author);
			if(repair)
			{
				const capture=captures.find(b=>b.pass===pass).builds.find(b=>b.route===route);
				order.push(prefix+"call "+hash(capture));
			}
			order.push(prefix+"verified "+hash({row,trial}));
			for(const f of ["trial.json","model.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"])inventory.push(join(dir,f));
			if(pass==="first")
			{first=row;inventory.push(join(dir,"handoff",row.archive.path));}else assert.deepEqual(row,first);
		}
		rows.push({...first,trials});
	}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	if(repair)checkRecursiveWitBuilds(captures,rows.map(r=>({...r,path: r.route})));
	const c={product: repair?workshopPackageProduct:liveProduct,harness: liveHarness,verifier: lane.verifier,rows,...repair?{captures}:{}};assert.equal(raw.toString(),canonicalJson(c));
	const comparison=sha256(raw);order.push(suite.label+" paired "+comparison);assert.deepEqual(events.filter(l=>[...Object.keys(suite.trees),"paired"].some(k=>l.startsWith(suite.label+" "+k+" "))),order);
	return {scope: suite.scope,...c,comparison,positions: suite.positions(rows)};
}
/**
 * Reject another job, attempt or product, modified observations, and positions without a real public call.
 *
 * @param r - Verified durable hosted receipt.
 * @param lane - Trusted run and job independent of the uploaded data.
 * @param suite - Expected application and routes, not selected by the upload.
 */
export function verifiedWitSpecialPositions(r,lane=witSpecialLane,suite=specialSuite)
{
	const {hosted,product,harness,verifier,rows}=r;
	assert.deepEqual([r.scope,product,harness,verifier,hosted.run,hosted.job,hosted.attempt],[suite.scope,liveProduct,liveHarness,lane.verifier,lane.run,lane.job,1]);
	assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);assert.match(hosted.log,/^[a-f0-9]{64}$/u);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.equal(r.comparison,hash({product,harness,verifier,rows}));const ids=suite.positions(rows);assert.deepEqual(r.positions,ids);return ids;
}
export const witValueUploads={"--specialized-wit": {lane: witSpecialLane,suite: specialSuite},"--fixed-fin-wit": {lane: witFinLane,suite: finSuite}};
const firstFields="06a35f032878e10d97db8ac455e412b329691c1d";
for(const [name,shape,verifier,run,job] of [
	["aliases","alias",firstFields,48914614341,150438346865]
	, ["lists","list",firstFields,48914614089,150438345844]
	, ["variants","variant","0eb8fe4131d1a6ec7b0da4c73f7093efc00b4dc4",48915292110,150440659549]
]){
	const only="fields-wit-"+name,lane={...witSpecialLane,verifier,run,job,only,tag: "unified-"+only,title: "Installed Wasmtime "+shape+" record fields"};
	witValueUploads["--"+only]={lane,suite: witContainerFields(name)};
}
for(const [only,suite,title,run,job] of [
	["values-wit-subtype",directSubtypeWitSuite,"Installed Wasmtime Subtype arguments and results",48916233096,150443816206]
	, ["values-wit-fin-field",finFieldWitSuite,"Installed Wasmtime Fin record fields",48916402824,150444392494]
]) {
	const verifier="0ad8b88e9fe9d30c8bf7bb06790e262ab591bbe5";
	witValueUploads["--"+only]={suite,lane: {...witSpecialLane,only,title,run,job,verifier,tag: "unified-"+only}};
}
for(const [kind,title,run,job] of [
	["subtype","Installed Wasmtime Subtype callbacks",48916905833,150446050608]
	, ["fin","Installed Wasmtime Fin callback inputs",48916991003,150446332844]
]) {
	const only="values-wit-"+kind+"-callback",verifier="bfce2f623ae5b8b26f46eb6185db70fde3e27008";
	witValueUploads["--"+only]={suite: witCheckedCallbackSuite(kind),lane: {...witSpecialLane,only,title,run,job,verifier,tag: "unified-"+only}};
}
for(const [only,suite,title,verifier,run,job] of [
	["values-wit-fin-reply",witFinRepliesSuite,"Installed Wasmtime optional Fin callback replies","62771f5426d3333c56b91efed1bd561676ef2367",48920138233,150457003890]
	, ["values-wit-recursive-field",witRecursiveFieldSuite,"Installed Wasmtime recursive record fields","73be2c60c24cc12e14279404f5ead165c2039006",48920311263,150457591825]
]) {
	witValueUploads["--"+only]={suite,lane: {...witSpecialLane,only,title,run,job,verifier,tag: "unified-"+only}};
}
