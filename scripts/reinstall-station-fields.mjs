/** @file Reopen both actual Station builds and independently install each exact archive on stock PHP/Ruby hosts. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {stationLanes} from "./lib/candidate-station-fields.mjs";
import {stationArchive} from "./lib/candidate-station-field-archives.mjs";
import {stationSpec,stationOrigin,openStationOriginals} from "./lib/candidate-station-originals.mjs";
import {repairedStationInputs,stationRoutes,checkStationCapture} from "./lib/repaired-station-builds.mjs";
import {originalStationAcceptance,stationInstalledScope,repairedStationProducer,checkStationControl,stationInstalledCases} from "./lib/station-installed-keys.mjs";
import {installStockStationPhp,installStockStationRuby} from "./lib/stock-station-install.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
const [mode,checkout,out,saved,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&out&&!extra.length);if(repair)assert.equal(saved,undefined);
const product=repair?workshopPackageProduct:corpusCandidate,cwd=await realpath(checkout),inputs=await repairedStationInputs(cwd,product),hash=v=>sha256(canonicalJson(v));
const ruby=await realpath(process.env.LEAN_BRIDGE_RUBY),old=originalStationAcceptance(),producer=repair?repairedStationProducer:{verifier: stationSpec.verifier,...stationOrigin},groups={},records={},roots=new Set();
const spec=repair?{verifier: producer.verifier,groups: ["php/ordinary","php/reviewed","ruby/ordinary","ruby/reviewed"],workflow: "repaired-station-fields.yml",tag: "ci/vo1224-repaired-station-fields/",title: "Build both Station field packages twice per author route",start: "clean Station field compiler build",finish: "Verified Station field compiler builds: ",steps: ["Check out the verifier","Check out the immutable candidate","Verify immutable Station inputs and prepare pinned Lean","Capture all eight cold Station field builds",...Object.keys(stationLanes).map(l=>"Retain "+l+" Station archives and both compiler captures")],uploads: Object.fromEntries(Object.keys(stationLanes).map(l=>[l,["station-field-builds-"+l+"-"+product+"-",256]]))}:stationSpec;
const origin=fetchCandidateTrialOrigin(spec,{run: producer.run,job: producer.job}),provenance={kind: repair?"authenticated-repaired-producer":"authenticated-historical-control",...repair?{}:{acceptance: hash(old)},hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: {}};
for(const lane of Object.keys(stationLanes))
{
	const a=origin.uploads[lane];provenance.uploads[lane]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	await withBoundedCandidateArchive(a,saved?join(saved,lane+"-original.zip"):null,256,async root=>{
		const routes={};
		if(repair)
{
			await assertTrialNames(root,stationRoutes);
			for(const route of stationRoutes)
{
				const dir=join(root,route),packageDir=join(dir,"package"),group=await read(join(dir,"group.json")),trials=[];await assertTrialNames(dir,["first","second","group.json","package"]);
				await assertTrialNames(packageDir,["handoff","binding-ir.json","host-export-evidence.json",...route==="reviewed"?["public.binding-ir.json"]:[]]);
				const opened=await stationArchive(lane,packageDir,route,inputs.inputs[lane],ruby);
				for(const pass of ["first","second"])
{const record=join(dir,pass);await assertTrialNames(record,["capture.json","data.json"]);const data=await read(join(record,"data.json")),capture=await read(join(record,"capture.json"));checkStationCapture(capture,data,roots);assert.deepEqual(data.archiveFacts,opened.facts);assert.deepEqual(data.ir,await read(join(packageDir,"binding-ir.json")));assert.deepEqual(data.elaboration,await read(join(packageDir,"host-export-evidence.json")));assert.deepEqual(data.receipt,await read(join(packageDir,"handoff/package-set-receipt.json")));trials.push({capture,data});}
				const data=trials[0].data;assert.deepEqual(data,trials[1].data);assert.deepEqual(group,{product,verifier: producer.verifier,lane,route,inputs: inputs.inputs[lane],trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)}))});assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[lane+"/"+route]);groups[lane+"/"+route]=hash(group);
				const stock=await (lane==="php"?installStockStationPhp:installStockStationRuby)(join(packageDir,"handoff"),opened,inputs.clients[lane]);routes[route]={group,trials,data,opened,stock};console.log(lane+" "+route+": stock original field caller passed before and after relocation");
}
			records[lane]={routes};
}else
{
			const original=await openStationOriginals(root,lane,inputs.inputs[lane],origin,ruby);assert.deepEqual(original.originals,old.records[lane].originals);assert.equal(original.comparison,old.records[lane].comparison);
			for(const route of stationRoutes)
{const opened=original.opened[route];assert.deepEqual(opened.facts,old.records[lane].facts[route]);const stock=await (lane==="php"?installStockStationPhp:installStockStationRuby)(join(root,"second",route,"handoff"),opened,inputs.clients[lane]);routes[route]={opened,stock};console.log(lane+" "+route+": stock historical field caller passed before and after relocation");}
			records[lane]={original: old.records[lane],routes};
}
	});
}
if(repair)
{assert.equal(roots.size,16);assert.equal(hash(groups),origin.comparison);}
const result={schemaVersion: 1,scope: stationInstalledScope,product,verifier: producer.verifier,inputs: inputs.inputs,provenance,records};
if(repair)stationInstalledCases(JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/station-control.json",import.meta.url))),result,new Set());else checkStationControl(result);
const raw=canonicalJson(result);await writeFile(out,raw,{flag: "wx"});console.log("Verified "+(repair?"repaired":"control")+" independent Station fields "+sha256(raw));
