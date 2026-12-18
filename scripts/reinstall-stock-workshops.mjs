/** @file Authenticate the real Workshop/Peer SDK uploads and run stock C and C++ clients on an offline filesystem. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {originalHostWorkshops} from "./lib/repaired-workshop-hosts.mjs";
import {workshopBuilder} from "./lib/successor-workshop-sdk.mjs";
import {workshopBuildFacts} from "./lib/successor-workshop-evidence.mjs";
import {checkStockWorkshops,repairedWorkshopVerifier,validateWorkshopProducer} from "./lib/stock-workshop-evidence.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {nativeUnitImage} from "./lib/repaired-native-unit-installs.mjs";
import {measureStockNativeCompilers} from "./lib/stock-native-compiler.mjs";
import {cpanConsumerModules,runOfflineLinuxConsumer} from "./lib/repaired-perl-tariff-container.mjs";
const [out,mode,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok(out&&(repair?extra.length===3:mode==="--control"&&!extra.length));
const [run,job]=extra.map(Number);if(repair)assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
const old=await originalHostWorkshops(),raw=await readFile(new URL("../docs/evidence/successor-c601940/workshop-build-hosted.json",import.meta.url));assert.equal(sha256(raw),old.parent);
const control=JSON.parse(raw),lane={...workshopBuilder,...repair?{run,job,tag: "repaired-sites-workshop",verifier: repairedWorkshopVerifier,artifactProduct: workshopPackageProduct}:{}};
const {a,events,log}=singleSuccessorUpload(lane),compilers=measureStockNativeCompilers(),pairs=[],hash=v=>sha256(canonicalJson(v));
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const repo=fileURLToPath(new URL("..",import.meta.url)),worker=join(repo,"scripts/stock-workshop-clients.mjs"),modules=cpanConsumerModules(repo,[worker]);
const producer=await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	const sdks={},build=await workshopBuildFacts(root,events,{...repair?{repairedVerifier: lane.verifier}:{},onSdk: s=>{sdks[s.record.host+"/"+s.record.route]=s;}});
	const original=JSON.parse(await readFile(join(root,"comparison.json"))),inventory=["comparison.json"];
	for(const pass of ["first","second"])for(const row of build.rows)
{
		const path=join(pass,row.host,row.route);for(const f of ["binding-ir.json","host-export-evidence.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"])inventory.push(join(path,f));
		if(pass==="first")inventory.push(join(path,"handoff",row.archive.path));
}assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	let producer;
	if(repair)
{
		validateWorkshopProducer(old,control,original);assert.deepEqual(build.sdks,control.build.sdks);
		const order=original.pairs.map(p=>["Workshop deployed",p.pass,p.host,p.route,p.order.join(","),hash(p)].join(" "));order.push("Workshop repaired "+hash(original));
		assert.deepEqual(events.filter(l=>/^Workshop (?:deployed|repaired) /u.test(l)),order);
		producer={scope: "two-builds-installed-workshop-sdks",product: workshopPackageProduct,verifier: lane.verifier,hosted,comparison: original,build};
}else
{
		const {attempt,...origin}=hosted;assert.equal(attempt,1);
		assert.deepEqual({...origin,verifier: lane.verifier,comparison: hash(original)},control.origin);assert.deepEqual(build,control.build);producer=control;
}
	const scratch=await mkdtemp(join(tmpdir(),"workshop-clients-"));try
{
		for(const host of ["c","cpp"])for(const route of ["ordinary","reviewed"])
{
			const workshop=sdks[host+"/"+route],peer=sdks[host+"/peer"],source=join(repo,"tests/fixtures/c-host-members/consumer."+host);
			const b=canonicalJson({host,route,workshop,peer}),pin=sha256(b),input=join(scratch,host+"-"+route+".json");await writeFile(input,b,{flag: "wx"});
			const result=runOfflineLinuxConsumer(worker,[input,pin,source],[...modules,input,source,workshop.archivePath,peer.archivePath],nativeUnitImage,1024);
			assert.equal(result.pin,pin);pairs.push(...result.pairs);console.log("Installed Workshop and Peer:",host,route,"both link orders");
}
}finally
{await rm(scratch,{recursive: true});}return producer;
});
const r={scope: "independent-paired-workshops",product: producer.product,producer: hash(producer),origin: repair?hosted:control.origin,image: nativeUnitImage,compilers,pairs};
checkStockWorkshops(old,control,producer,r);if(repair)await writeFile(extra[2],canonicalJson(producer),{flag: "wx"});
await writeFile(out,canonicalJson(r),{flag: "wx"});console.log(mode,"independent Workshop receipt",hash(r));
