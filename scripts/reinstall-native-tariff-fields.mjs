/** @file Exercise the distinct Tariff field clients on the same authenticated native SDKs, without another Lean build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {nativeFunctionsLane,repairedNativeFunctionsLane,replayNativeFunctions,verifiedNativeFunctionPositions} from "./lib/successor-native-functions-upload.mjs";
import {checkNativeFunctionInstalls} from "./lib/repaired-native-function-installs.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {tariffFieldPositions,tariffFieldSites,tariffPasses,tariffParent,tariffTrialInputs} from "./lib/successor-tariff-fields.mjs";
import {exchangeBindingHash} from "./lib/candidate-exchange-placements.mjs";
const args=process.argv.slice(2),fixed=args[0]==="--private-client-path";if(fixed)args.shift();
const [mode,file,out,zip,...extra]=args,repair=mode==="--repair";assert.ok((repair||mode==="--controls")&&out&&!extra.length);
const raw=await readFile(file),parent=JSON.parse(raw),parentDigest=sha256(raw);assert.equal(raw.toString(),canonicalJson(parent));
if(repair)checkNativeFunctionInstalls(parent,parent.independent);else assert.equal(parentDigest,tariffParent);
verifiedNativeFunctionPositions(parent,repair);
const lane=repair?repairedNativeFunctionsLane(parent.hosted.run,parent.hosted.job):nativeFunctionsLane,{a,events,log}=singleSuccessorUpload(lane);
assert.deepEqual([a.id,a.size_in_bytes,a.digest,sha256(log)],[parent.hosted.upload,parent.hosted.bytes,parent.hosted.digest,parent.hosted.log]);
const read=(rev,path)=>execFileSync("git",["show",rev+":"+path],{cwd: new URL("../",import.meta.url)});
const trials=await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const checked=await replayNativeFunctions(root,events,read,lane);
	assert.deepEqual(Object.keys(parent).sort(),[...Object.keys(checked),"scope","hosted",...repair?["independent"]:[]].sort());
	for(const [key,value] of Object.entries(checked))assert.deepEqual(parent[key],value,key);
	const rows=[];
	for(const pass of tariffPasses)for(const [i,r] of parent.rows.entries())
	{
		const {row,caller,selected}=await tariffTrialInputs(parent,i,pass),dir=join(root,pass);
		const model=JSON.parse(await readFile(join(dir,"author",r.route,"model.json")));
		assert.deepEqual([sha256(canonicalJson(model)),exchangeBindingHash(model.bindingIr)],[r.model,r.binding]);
		const sites=tariffFieldSites(model.bindingIr);row.tariffFields=true;
		const trial=await replayNativeCallbackInstall("tariff-fields",row,join(root,"first/sets",r.route,r.archive.path),caller,selected,null,undefined,fixed);
		rows.push({pass,host: r.host,route: r.route,model: r.model,binding: r.binding,sites,trial});console.log(pass+"/"+r.route+"/"+r.host+": installed and relocated original Tariff field caller");
	}
	return rows;
});
const data={product: parent.product,parent: parentDigest,origin: parent.hosted,trials},positions=await tariffFieldPositions(data,parent,parentDigest);
const receipt={scope: (repair?"repaired":"historical")+"-stock-native-tariff-fields",data,positions};
const bytes=canonicalJson(receipt);await writeFile(out,bytes,{flag: "wx"});console.log("Checked "+positions.length+" distinct field positions: "+sha256(bytes));
