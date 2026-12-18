/** @file Independently join the native Shop/Telemetry executions to both exact builds, their public SDK files, and the frozen Lean oracle. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCases,corpusHostCase,corpusLibraries} from "../tests/fixtures/type-corpus/cases.mjs";
import {corpusCaseSupported,validateCorpusObservation} from "../tests/helpers/type-corpus.mjs";
import {corpusCFamilySource} from "../tests/helpers/type-corpus-c-source.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {oracleLibraries,oracleProfiles,oracleRoutes,oracleTargets,replayOraclePackageSet} from "./lib/candidate-oracle-handoff.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {scriptedOracleInstall} from "./lib/successor-scripted-oracle.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {nativeOracleInputPins} from "./lib/repaired-native-oracle-inputs.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {repairedNativeOracleProducer} from "./lib/repaired-native-oracle-deliveries.mjs";
import {reinstallScriptedOracle} from "./lib/repaired-oracle-scripted-installs.mjs";
import {checkStagedUploadSet} from "./lib/repaired-native-value-run.mjs";

const [library,route,dest,...options]=process.argv.slice(2),scripted=options[0]==="--scripted-installs";
const repair=options[0]==="--repair",scriptControl=options[0]==="--rehearse-scripting",fresh=repair||options[0]==="--rehearse-repair",[saved,...rest]=scripted||fresh||scriptControl?options.slice(1):options;
assert.ok(dest&&!rest.length&&!saved?.startsWith("--")&&oracleLibraries.includes(library)&&oracleRoutes.includes(route));
const verifier=repair?repairedNativeOracleProducer:"5aacc062c03e49ce9e27353113e48e0623754a48",product=repair?workshopPackageProduct:"c601940973e36c37c08b118f29538180f435b2ae";
const tag="ci/vo1224-"+(repair?"repaired":"successor")+"-native-oracle/"+verifier,repo="seanmorris/lean-bridge",api=path=>JSON.parse(corpusApi(path));
const only=xs=>{assert.equal(xs.length,1);return xs[0];};
const runId=repair?only(api("workflows/successor-native-oracle.yml/runs?head_sha="+verifier+"&event=create&per_page=100").workflow_runs.filter(r=>r.head_branch===tag)).id:48869299929,run=api("runs/"+runId);
assert.deepEqual([run.id,run.run_attempt,run.event,run.head_branch,run.head_sha,run.path],[runId,1,"create",tag,verifier,".github/workflows/successor-native-oracle.yml"]);
assert.deepEqual([run.repository.full_name,run.head_repository.full_name],[repo,repo]);
const job=only(api("runs/"+runId+"/attempts/1/jobs?per_page=100").jobs.filter(j=>j.name===library+" / "+route+" – original Lean oracle and stock native consumers"));
assert.deepEqual([job.run_id,job.head_sha,job.status,job.conclusion],[runId,verifier,"completed","success"]);
for(const name of ["Compare two fresh builds and execute installed clients against the independent Lean oracle","Retain content-addressed original packages and consumer observations"])
	assert.equal(only(job.steps.filter(s=>s.name===name)).conclusion,"success");
const page=api("runs/"+runId+"/artifacts?per_page=100"),{artifacts}=page;
if(fresh||scriptControl)
{
	assert.equal(job.runner_group_name,"GitHub Actions");
	checkStagedUploadSet(run,page,oracleLibraries.flatMap(l=>oracleRoutes.map(r=>"oracle-"+l+"-"+r+"-"+product)),repair?"oracle-"+library+"-"+route+"-"+product:null);
}
const a=api("artifacts/"+only(artifacts.filter(a=>a.name==="oracle-"+library+"-"+route+"-"+product)).id);
assert.deepEqual([a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[false,runId,verifier,tag,run.repository.id,run.repository.id]);
const log=scripted||fresh||scriptControl?corpusApi("jobs/"+job.id+"/logs"):null;
if(log)
{
	const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,a);
	if(repair)assert.equal(events.filter(e=>e===library+"/"+route+" repaired oracle inputs "+nativeOracleInputPins[library+"/"+route]).length,1);
}
const old=async(key,pin)=>{
	const bytes=await readFile(new URL("../docs/evidence/candidate-226b7fe8/native-oracle-"+key+".json",import.meta.url));
	assert.equal(sha256(bytes),pin);return JSON.parse(bytes);
};
const base=only((await old("corpus","0815333d1d3fc4a244372c909101a4913cf0d471d931a7c2ba4b864c88aabf73")).accepted.filter(x=>x.library===library&&x.route===route));
const prior=(await old("deployment","b26761bcebcd53513175005d8299471b99c1c636c62d9d7fed467857297158aa")).trials.filter(x=>x.library===library&&x.route===route);
const l=only(corpusLibraries.filter(x=>x.id===library)),cases=corpusCases(l);
const result=await withBoundedCandidateArchive(a,saved,320,async root=>{
	const q=JSON.parse(await readFile(join(root,"qualification.json"))),bytes=await readFile(join(root,"runs.json")),runs=JSON.parse(bytes);
	assert.deepEqual([q.product,q.verifier,q.library,q.route,q.oracle,q.runs,runs.map(r=>r.profile)],[product,verifier,library,route,base.oracle,sha256(bytes),oracleProfiles]);
	assert.equal(q.copies.length,2);assert.deepEqual(q.copies[0],q.copies[1]);const [copy]=q.copies;
	const blobs=new Set(),native={},installs={},reinstalls={},namedScripts={},positions=new Set();let model;
	for(const pass of ["release-0","release-1"])
	{
		const dir=join(root,library,route,pass),{receipt,result}=await replayOraclePackageSet(root,dir),raw=await readFile(join(dir,"model.json"));
		model=JSON.parse(raw);assert.deepEqual([sha256(raw),hashBindingIr(model.bindingIr),receipt.source.treeSha256,result.receiptSha256],[base.model,base.bindingIr,base.source,copy.receipt]);
		assert.deepEqual([copy.model,copy.bindingIr,copy.source],[base.model,base.bindingIr,base.source]);
		const config=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json")));assert.deepEqual(Object.keys(config.targets).sort(),oracleTargets);
		const review=model.sourceIdentity.reviewedBindingIr;assert.equal(Boolean(review),route==="reviewed-ir");
		if(review)
		{
			assert.equal(review.path,"reviewed.binding-ir.json");assert.equal(sha256(await readFile(join(dir,review.path))),review.sourceSha256);
		}
		else assert.deepEqual(config.exports,l.operations.map(x=>l.module+"."+x));
		const archives=receipt.packages.map(p=>({target: p.target,archive: only(p.artifacts),runtime: p.runtimeIdentity})).sort((a,b)=>a.target.localeCompare(b.target));
		assert.deepEqual(copy.archives,archives);for(const {archive} of archives)blobs.add(archive.sha256);
	}
	assert.deepEqual((await readdir(join(root,"blobs"))).sort(),[...blobs].sort());
	for(const r of runs)
	{
		assert.deepEqual([r.receiptSha256,r.bindingIrSha256,r.sourceTreeSha256,r.declarationEvidence.modelSha256,r.oracleEvidence.resultSha256],[copy.receipt,base.bindingIr,base.source,base.model,base.oracle]);
		assert.equal(sha256(canonicalJson(r.oracle)),base.oracle);validateCorpusObservation(l,cases,r.oracle,r.observation);
		for(const k of ["sourcesRemovedBeforeInstall","compilerPathDisabled","offlineInstall"])assert.equal(r.isolation[k],true);
		if(scripted||fresh||scriptControl)
		{
			if(["python","ruby"].includes(r.profile))
			{
				installs[r.profile]=scriptedOracleInstall({root,library: l,route,product,model,copy,cases,row: r,log: log.toString()});
				if(repair||scriptControl)namedScripts[r.profile]={observation: r.observation,trials: reinstallScriptedOracle(root,library,r,installs[r.profile])};
			}
			if(scripted||scriptControl)continue;
		}
		if(!["c","cpp"].includes(r.profile))continue;
		const projection=q.native[r.profile],priorTrial=only(prior.filter(t=>t.profile===r.profile)),e=r.cFamily;
		const {archive,runtime}=only(copy.archives.filter(x=>x.target===r.profile));
		assert.deepEqual([r.archiveSha256,projection.archive,r.runtimeIdentity],[archive.sha256,archive.sha256,runtime]);
		const files=readClosedPackageTarGz(await readFile(join(root,"blobs",archive.sha256)),{root: basename(archive.path,".tar.gz")});
		const rawManifest=files.get("lean-bridge-package.json"),m=JSON.parse(rawManifest);assert.equal(sha256(rawManifest),e.packageReceiptSha256);
		assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
		assert.equal(sha256(files.get("share/lean-bridge/component/model.json")),base.model);
		assert.deepEqual(JSON.parse(files.get("share/lean-bridge/component/binding-ir.json")),model.bindingIr);
		for(const [path,identity] of Object.entries(m.files))
		{const f=files.get(path);assert.deepEqual({bytes: f.length,sha256: sha256(f)},identity);}
		const libs=Object.fromEntries(Object.entries(m.files).filter(([k])=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(k)));
		assert.deepEqual(libs,e.libraries);assert.equal(Object.keys(libs).length,r.profile==="c"?6:4);
		assert.deepEqual([m.runtimeIdentity,m.bindingIrSha256,sha256(corpusCFamilySource(l,r.profile)),e.consumerSourceSha256],[runtime,base.bindingIr,priorTrial.source,priorTrial.source]);
		assert.equal(sha256(files.get("lib/pkgconfig/"+m.pkgConfig+".pc")),e.pkgConfig.manifestSha256);
		assert.equal(sha256(files.get("lib/cmake/"+m.cmakePackage+"/"+m.cmakePackage+"Config.cmake")),e.cmake.manifestSha256);
		const {hostVersion,...obs}=r.observation;assert.ok(hostVersion);const rejected=obs.results.filter(x=>x.status==="rejected-at-compile-time");
		obs.results=obs.results.filter(x=>x.status!=="rejected-at-compile-time");
		const fingerprint=sha256(JSON.stringify(JSON.parse(canonicalJson(obs))));
		assert.deepEqual([projection.observation,projection.caller,projection.refusals],[priorTrial.control.observation,priorTrial.source,rejected.length]);
		assert.equal(fingerprint,priorTrial.control.observation);assert.ok(rejected.length && rejected.every(x=>x.diagnostics.length));
		assert.deepEqual(projection.stock,e.stockDeployment);assert.deepEqual(projection.binaries,e.executables);
		assert.deepEqual(Object.keys(projection.stock).sort(),["cmake","pkg-config"]);
		const selected=Object.fromEntries(Object.entries(libs).map(([k,v])=>[k,v.sha256]));
		for(const k of ["cmake","pkg-config"])
		{
			const stage=projection.stock[k];assert.deepEqual([stage.installed,stage.relocated,stage.observation],[selected,selected,sha256(canonicalJson(obs))]);
			assert.match(projection.binaries[k],/^[0-9a-f]{64}$/u);assert.match(stage.stdout,/^[0-9a-f]{64}$/u);
		}
		for(const entry of cases)
		{
			const kind=corpusHostCase(entry,r.profile).expectation.kind;
			if(!corpusCaseSupported(l,entry,r.profile)||kind==="compile-rejection")continue;
			assert.equal(only(obs.results.filter(x=>x.id===entry.id)).status,kind==="lean-oracle"?"matched":"rejected-as-expected");
			if(kind!=="lean-oracle")continue;
			for(const c of entry.coverage)for(const p of c.positions)positions.add([r.profile,c.shape,route,p].join("/"));
		}
		native[r.profile]={...projection,results: obs.results.length,errors: obs.errors.length};
		if(fresh)
		{
			const header=await readFile(new URL("../tests/fixtures/type-corpus/consumers/c-family.h",import.meta.url));
			assert.equal(sha256(header),"27088f9c3fa70ccec3503d81378210cd3b852f06ec9271a9081a9888ac3d0469");
			const names=Object.fromEntries(Object.entries(selected).map(([p,d])=>[basename(p),d]));
			const row={
				profile: r.profile
				, path: route
				, receipt: copy.receipt
				, binding: base.bindingIr
				, runtime
				, manifest: sha256(rawManifest)
				, archive
				, caller: priorTrial.source
				, libraries: Object.keys(names).sort()
				, checks: obs.results.length
				, stdout: projection.stock.cmake.stdout
				, oracle: {header: sha256(header),errors: obs.errors.length}
			};
			assert.equal(row.stdout,projection.stock["pkg-config"].stdout);
			const trial=await replayNativeCallbackInstall(library+"/"+r.profile,row,join(root,"blobs",archive.sha256),corpusCFamilySource(l,r.profile),names,header);
			reinstalls[r.profile]={row,selected: names,trial};
		}
	}
	if(scriptControl)return {scope: "historical-native-oracle-scripting-controls",receipt: copy.receipt,oracle: base.oracle,runs: q.runs,log: sha256(log),installs,namedScripts};
	if(scripted)return {scope: "successor-scripted-oracle-primary-installations",receipt: copy.receipt,model: base.model,source: base.source,oracle: base.oracle,installs,log: sha256(log),runs: q.runs,python312: "not-observed"};
	const original={receipt: copy.receipt,model: base.model,source: base.source,oracle: base.oracle,native,observedPositions: [...positions].sort()};
	return fresh?{...original,scope: repair?"repaired-native-oracle-install":"historical-native-oracle-install-control",...repair?{inputs: nativeOracleInputPins[library+"/"+route],namedScripts}:{},log: sha256(log),runs: q.runs,scripted: installs,reinstalls}:original;
});
const hosted={run: runId,attempt: 1,job: job.id,upload: a.id,digest: a.digest,bytes: a.size_in_bytes};
await writeFile(resolve(dest),canonicalJson({product,verifier,library,route,hosted,...result}),{flag: "wx"});
console.log(library+"/"+route+(scriptControl?": independently reinstalled the original gem and wheel on three hosts":scripted?": authenticated Python 3.11 and Ruby 3.3 installs; Python 3.12 remains separate":": authenticated stock C and C++ pkg-config/CMake executions; "+result.observedPositions.length+" distinct observed positions"));
