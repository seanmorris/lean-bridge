/** Replay the original CLR field caller from independent ordinary/reviewed NuGet builds. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {hostRecordInputs} from "./lib/candidate-host-record-inputs.mjs";
import {sdkFreeDotnet} from "./lib/candidate-clr-field-observer.mjs";
import {checkClrFieldArchive} from "./lib/candidate-clr-field-archive.mjs";

const [checkout,destination,...rest]=process.argv.slice(2);assert.ok(checkout&&destination&&!rest.length);
const cwd=await realpath(checkout),out=resolve(destination),preflight=destination==="--preflight";
const git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",corpusCandidate+":"+p);
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const inputs=hostRecordInputs("dotnet",get),sha=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag:"wx"});
const url=p=>JSON.stringify(pathToFileURL(join(cwd,p)).href);
const title="installed NuGet records separate copied CLR arrays from application-owned fields";
const source=async path=>{const b=get(path);assert.deepEqual(await readFile(join(cwd,path)),b);return b;};
const helpers=["lake-workspace","offline-author-cli","native-effect-consumers","package-set"];
const controls={};for(const path of [...helpers.map(k=>"tests/helpers/"+k+".mjs"),"tests/fixtures/dotnet-host-record/Program.cs","tests/fixtures/dotnet-host-record/WrongMeter.cs","tests/fixtures/dotnet-host-record/Workshop.lean","src/release/package-set-receipt.mjs"])controls[path]=sha256(await source(path));
const entry=await source(inputs.test);assert.equal(sha256(entry),inputs.testSha);
const scratch=await mkdtemp(join(tmpdir(),"lb-candidate-clr-field-"));
async function stage(root,trial,temporary,dotnet,runtime){
	const file=join(root,inputs.test),folder=dirname(file);await mkdir(folder,{recursive:true});
	await symlink(join(cwd,"src"),join(root,"src"),"dir");
	for(const name of ["lake-workspace","offline-author-cli"])await symlink(join(cwd,"tests/helpers/"+name+".mjs"),join(folder,name+".mjs"));
	await writeFile(file,entry,{flag:"wx"});
	const wrapper=join(folder,"native-effect-consumers.mjs");
	await writeFile(wrapper,[
		"import {runNativeTool as run} from "+url("tests/helpers/native-effect-consumers.mjs")+";",
		"import {retainPackageSetEvidence as retain} from "+url("tests/helpers/package-set.mjs")+";",
		"import {readVerifiedPackageSetReceipt as verify} from "+url("src/release/package-set-receipt.mjs")+";",
		"import {observeClrFieldTools} from "+JSON.stringify(new URL("./lib/candidate-clr-field-observer.mjs",import.meta.url).href)+";",
		"export const runNativeTool=observeClrFieldTools({run,retain,verify,..."+JSON.stringify({inputs,trial,temporary,dotnet,runtime})+"});"
	].join("\n"),{flag:"wx"});
	assert.equal(typeof (await import(pathToFileURL(wrapper))).runNativeTool,"function");
	return file;
}
try{
	if(preflight){
		await stage(join(scratch,"staging"),join(scratch,"unused"),scratch,"/unused/dotnet","/unused/runtime");
		console.log("Verified original CLR test, caller, negative client, independent reviewed input and observer imports:",sha({inputs,controls}));
	}else{
		const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
		const dotnet=await realpath(process.env.LEAN_BRIDGE_DOTNET),runtime=join(scratch,"runtime-only");
		const tools={sdk:execFileSync(dotnet,["--version"],{encoding:"utf8"}).trim(),binary:sha256(await readFile(dotnet)),versions:await sdkFreeDotnet(dotnet,runtime)};
		assert.equal(tools.sdk,"8.0.424");await mkdir(out);const control=join(out,"control");await mkdir(control);const trials=[];
		for(const pass of ["first","second"]){
			const temporary=join(scratch,pass),trial=join(out,pass),reports=join(control,pass);await mkdir(temporary);await mkdir(trial);await mkdir(reports);
			const file=await stage(join(scratch,pass+"-test"),trial,temporary,dotnet,runtime),env={...process.env,TMPDIR:temporary,LEAN_BRIDGE_CACHE:"off",LEAN_BRIDGE_DOTNET_HOST_RECORD_EVIDENCE:reports};
			console.log("CLR host fields "+pass+" started");
			let tap;try{tap=execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1",file],{cwd,env,encoding:"utf8",timeout:32*60_000,maxBuffer:4<<20});}
			catch(e){console.error(String(e.stdout||"").slice(-12000));throw e;}
			checkCorpusTap(tap,title);await writeFile(join(reports,"run.tap"),tap,{flag:"wx"});
			const packs={},observations={};for(const route of ["ordinary","reviewed"]){
				const reportBytes=await readFile(join(reports,route+".execution.json")),report=JSON.parse(reportBytes);
				const installed=JSON.parse(await readFile(join(trial,route,"installed.json")));
				assert.equal(report.packageSetSha256,sha256(await readFile(join(reports,route+".package-set.json"))));
				assert.deepEqual([report.route,report.dotnet,report.reviewedSourceSha256,report.consumerSha256,report.wrongMeterSha256,report.packageSetSha256,report.observed],
					[route,tools.sdk,route==="ordinary"?null:inputs.reviewedInput,inputs.clients.dotnet.sha256,controls["tests/fixtures/dotnet-host-record/WrongMeter.cs"],installed.receipt,installed.observed]);
				assert.deepEqual([installed.closedFeed,installed.sdkFree,installed.secondMove],[true,true,true]);assert.equal(installed.restored,installed.archive);
				const {client,...pack}=installed;assert.match(client,/^[0-9a-f]{64}$/u);
				const archive=await checkClrFieldArchive(join(trial,route,"handoff"),route,inputs,installed);
				packs[route]={...pack,archiveContents:archive};observations[route]={client,report:sha256(reportBytes)};
				console.log(pass+" "+route+" installed CLR host fields "+sha(packs[route]));
			}
			trials.push({pass,packs,observations,tap:sha256(tap)});guard();
		}
		assert.deepEqual(trials[0].packs,trials[1].packs);assert.notEqual(trials[0].packs.ordinary.receipt,trials[0].packs.reviewed.receipt);
		const report={schemaVersion:1,candidate:corpusCandidate,verifier,inputs,controls,tools,trials};await save(join(control,"comparison.json"),report);
		console.log("CLR host fields verified "+sha(report));
	}
}finally{await rm(scratch,{recursive:true});}
