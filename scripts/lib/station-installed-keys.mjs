/** @file Require independently executed public Station fields on both author routes and both stock hosts. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {stationLanes,stationInputPins} from "./candidate-station-fields.mjs";
import {stationReceiptKeys,stationReceiptHash} from "./candidate-station-receipt.mjs";
import {stationSpec,stationOrigin} from "./candidate-station-originals.mjs";
import {stationBuildPins,stationRoutes,checkStationCapture} from "./repaired-station-builds.mjs";
import {checkStockStationPhp,checkStockStationRuby} from "./stock-station-install.mjs";
const hash=v=>sha256(canonicalJson(v));
export const stationInstalledScope="independent-installed-station-host-fields";
export const repairedStationProducer={verifier: "9a11649dbe519572a0503243980a5207a9255136",run: 49218783187,job: 151415315992};
export const repairedStationUploads={
	php: {id: 16719244934,bytes: 102996446,digest: "sha256:f99c75692e7fecdb6be122bfeda1a11a593cdaf614fcbd027d706099328442f4"}
	, ruby: {id: 16720520938,bytes: 100353147,digest: "sha256:967a4a3fc5dbd762cc92512d5cb16275d7fd48da7433c77ad1a4c561da01953d"}
};
/** The original acceptance is authority for archive identities, not automatic repaired-product credit. */
export function originalStationAcceptance()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/station-fields.json",import.meta.url));assert.equal(sha256(raw),stationReceiptHash);
	const old=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(old));assert.equal(stationReceiptKeys(old).length,4);return old;
}
/**
 * Validate the complete fixed input inventory and preserve its sole reviewed helper-path difference.
 *
 * @param lane - Target-specific installation and verification settings.
 * @param inputs - Pinned source files and tool inputs.
 * @param repaired - Select the repaired release inputs.
 */
function checkInputs(lane,inputs,repaired)
{
	let control=inputs;
	if(repaired)
	{const runner="tests/helpers/native-effect-consumers.mjs";assert.equal(inputs.sources[runner],"3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285");control={...inputs,sources: {...inputs.sources,[runner]: "7a2b3469f976d29de40b044f48317576d5553e331f2b2b1d87d294a6c1801651"}};}
	assert.equal(hash(control),stationInputPins[lane]);
}
/**
 * Bind the archive's entire inventory, both identity fields and both actual relocated executions.
 *
 * @param lane - Target-specific installation and verification settings.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param row - Recorded observations for one author route.
 * @param inputs - Pinned source files and tool inputs.
 */
function checkInstalled(lane,route,row,inputs)
{
	const {opened,stock}=row,pin=stationBuildPins[lane][route],s=stationLanes[lane];assert.deepEqual(Object.keys(opened).sort(),["facts","files"]);
	assert.deepEqual([hash(opened.facts),hash(opened.files)],[pin.facts,opened.facts.files]);
	const client=readFileSync(new URL("../../tests/fixtures/"+lane+"-host-record/consumer."+(lane==="php"?"php":"rb"),import.meta.url));assert.equal(sha256(client),inputs.clients[s.host].sha256);
	(lane==="php"?checkStockStationPhp:checkStockStationRuby)(stock,opened,client);
}
/**
 * Historical controls must really run again, not just copy their earlier fresh-observation claim.
 *
 * @param r - Installation evidence for the selected release.
 */
export function checkStationControl(r)
{
	const old=originalStationAcceptance();assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,stationInstalledScope,corpusCandidate,stationSpec.verifier]);
	assert.deepEqual(Object.keys(r.inputs).sort(),["php","ruby"]);assert.deepEqual(Object.keys(r.records).sort(),["php","ruby"]);
	assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",acceptance: stationReceiptHash,hosted: {...stationOrigin,attempt: 1},log: old.log,comparison: old.comparison,uploads: Object.fromEntries(["php","ruby"].map(l=>[l,old.records[l].upload]))});
	for(const lane of ["php","ruby"])
	{const row=r.records[lane];checkInputs(lane,r.inputs[lane],false);assert.deepEqual(row.original,old.records[lane]);assert.deepEqual(Object.keys(row.routes).sort(),stationRoutes);
		for(const route of stationRoutes)
		{assert.deepEqual(row.routes[route].opened.facts,old.records[lane].facts[route]);checkInstalled(lane,route,row.routes[route],r.inputs[lane]);}
	}
	return r;
}
/**
 * Four actual host/author pairs, not one case for each field, build, alias, call or relocation.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param r - Installation evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function stationInstalledCases(control,r,occupied)
{
	checkStationControl(control);const p=repairedStationProducer;assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,stationInstalledScope,product,p.verifier]);
	assert.deepEqual(Object.keys(r.inputs).sort(),["php","ruby"]);assert.deepEqual(Object.keys(r.records).sort(),["php","ruby"]);
	const origin=r.provenance;assert.deepEqual([origin.kind,origin.hosted],["authenticated-repaired-producer",{run: p.run,job: p.job,attempt: 1}]);assert.match(origin.log,/^[a-f0-9]{64}$/u);
	assert.deepEqual(origin.uploads,repairedStationUploads);assert.equal(new Set(Object.values(origin.uploads).map(a=>a.id)).size,2);
	const roots=new Set(),groups={},keys=[];
	for(const lane of ["php","ruby"])
	{
		checkInputs(lane,r.inputs[lane],true);const row=r.records[lane];assert.deepEqual(Object.keys(row.routes).sort(),stationRoutes);
		const a=origin.uploads[lane];assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&a.bytes>0&&a.bytes<=256*2**20);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
		for(const route of stationRoutes)
		{
			const v=row.routes[route],{group,trials,data,opened,stock}=v;assert.deepEqual(Object.keys(v).sort(),["data","group","opened","stock","trials"]);
			assert.deepEqual(trials.map(t=>[t.capture.lane,t.capture.route,t.capture.pass]),["first","second"].map(pass=>[lane,route,pass]));assert.deepEqual(data,trials[0].data);assert.deepEqual(trials[0].data,trials[1].data);
			for(const t of trials)checkStationCapture(t.capture,t.data,roots);assert.deepEqual(opened.facts,data.archiveFacts);
			assert.deepEqual(group,{product,verifier: p.verifier,lane,route,inputs: r.inputs[lane],trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)}))});groups[lane+"/"+route]=hash(group);
			assert.deepEqual(opened,control.records[lane].routes[route].opened);checkInstalled(lane,route,v,r.inputs[lane]);assert.deepEqual(stock,control.records[lane].routes[route].stock);
			const key=[stationLanes[lane].host,"host-object",route==="ordinary"?"ordinary-source":"reviewed-ir","field"].join("/");assert.ok(!occupied.has(key),"already counted: "+key);keys.push(key);
		}
	}
	assert.equal(roots.size,16);assert.equal(hash(groups),origin.comparison);return keys;
}
/**
 * Admit only the separately executed stock controls and exact repaired installs into the release ledger.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedStationFields(control,raw,occupied)
{
	assert.equal(sha256(control),"61e53a12aa42010238e336909c7c7c1e9fdc76565f6eca155cdeebcc74e35d82");
	assert.equal(sha256(raw),"8af80a883127b28fe9e65bf11b306b997e31975b72391345ce813a88201eca28");
	const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return stationInstalledCases(c,r,occupied);
}
