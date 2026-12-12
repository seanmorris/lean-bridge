/** @file Count an installed C, C++, Python or Ruby position only when both Lean applications witnessed it on the same author route. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {oracleLibraries,oracleRoutes} from "./lib/candidate-oracle-handoff.mjs";
import {checkOracleScriptedDelivery,compareNativeOracleDelivery,repairedNativeOracleProducer} from "./lib/repaired-native-oracle-deliveries.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkStagedUploadSet} from "./lib/repaired-native-value-run.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {pairedOraclePositions} from "./lib/successor-oracle-intersection.mjs";
const [mode,dir,output,...extra]=process.argv.slice(2),control=mode==="--controls",scriptControl=mode==="--script-controls";assert.ok((control||scriptControl||mode==="--repair")&&dir&&output&&!extra.length);
const read=p=>readFile(new URL("../docs/evidence/successor-c601940/"+p,import.meta.url)),suites={},claims={},jobs=new Set(),uploads=new Set(),runs=new Set(),positions=new Set();
for(const library of oracleLibraries)for(const route of oracleRoutes)
{
	const pair=library+"/"+route,stem=library+"-"+route,f=stem+"-hosted.json",old=await read(f),sc=await read("scripted-oracle/"+f);
	const raw=await readFile(join(dir,stem+(control?"-control":"")+".json"),"utf8"),r=JSON.parse(raw);
	assert.equal(raw,canonicalJson(r));assert.deepEqual([r.library,r.route],[library,route]);
	jobs.add(r.hosted.job);uploads.add(r.hosted.upload);runs.add(r.hosted.run);
	if(scriptControl)
	{
		claims[pair]=new Set(checkOracleScriptedDelivery(sc,r,true));suites[pair]=r;continue;
	}
	const deliveries=compareNativeOracleDelivery(old,sc,r,control);
	claims[pair]=new Set([...r.observedPositions,...control?[]:checkOracleScriptedDelivery(sc,r,false)]);
	suites[pair]=control?{parent: sha256(old),scriptedParent: sha256(sc),upload: r.hosted.upload,reinstalls: r.reinstalls}:{r,deliveries};
}
assert.deepEqual([jobs.size,uploads.size,runs.size],[4,4,1]);
if(mode==="--repair")
{
	const [id]=runs,api=tail=>JSON.parse(corpusApi("runs/"+id+tail)),run=api(""),page=api("/artifacts?per_page=100"),jobPage=api("/attempts/1/jobs?per_page=100");
	const verifier=repairedNativeOracleProducer,tag="ci/vo1224-repaired-native-oracle/"+verifier,repo="seanmorris/lean-bridge";
	assert.deepEqual([run.id,run.head_sha,run.head_branch,run.event,run.path,run.repository.full_name,run.head_repository.full_name],[id,verifier,tag,"create",".github/workflows/successor-native-oracle.yml",repo,repo]);
	assert.deepEqual([jobPage.total_count,jobPage.jobs.length],[4,4]);
	const name=r=>"oracle-"+r.library+"-"+r.route+"-"+workshopPackageProduct;
	checkStagedUploadSet(run,page,Object.values(suites).map(({r})=>name(r)),null);
	for(const {r} of Object.values(suites))
	{
		const a=page.artifacts.find(x=>x.id===r.hosted.upload),j=jobPage.jobs.find(x=>x.id===r.hosted.job);assert.ok(a&&j);
		assert.deepEqual([a.name,a.digest,a.size_in_bytes,a.expired,a.workflow_run.id,a.workflow_run.head_sha],[name(r),r.hosted.digest,r.hosted.bytes,false,id,verifier]);
		assert.deepEqual([j.name,j.run_id,j.head_sha,j.status,j.conclusion],[r.library+" / "+r.route+" – original Lean oracle and stock native consumers",id,verifier,"completed","success"]);
	}
}
for(const route of oracleRoutes)for(const id of pairedOraclePositions(claims["shop/"+route],claims["telemetry/"+route],route))positions.add(id);
assert.equal(positions.size,control||scriptControl?164:328);
const b=canonicalJson({scope: control?"historical-native-oracle-controls":scriptControl?"historical-scripted-oracle-controls":"repaired-native-oracle-corpus",suites,...control||scriptControl?{}:{positions: [...positions].sort()}});
await writeFile(output,b,{flag: "wx"});console.log((control||scriptControl?"Historical controls: ":"Paired observations: ")+sha256(b));
