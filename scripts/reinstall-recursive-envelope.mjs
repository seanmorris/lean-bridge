/** Replay both cold handoffs and the original Envelope.tree callers through stock NuGet and Composer. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {composerDependency} from "./lib/candidate-composer-package-replay.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {envelopeReceiptHash,envelopeReceiptKeys} from "./lib/candidate-envelope-receipts.mjs";
import {checkEnvelopeClients,compareEnvelopePasses,openEnvelopeHandoff} from "./lib/candidate-envelope-replay.mjs";
import {strictFinPhp} from "./lib/candidate-php-direct-fin.mjs";
import {configureEnvelope,envelopeCaller,envelopeHosts,envelopeInputs,envelopePair,envelopePins,envelopeTargets} from "./lib/candidate-recursive-envelope.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {reinstallComposer} from "./lib/repaired-composer-install.mjs";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [mode,kit,route,dest,...args]=process.argv.slice(2),repair=mode==="--repair";
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"];
assert.ok(dest&&routes.includes(route)&&(repair?args.length===2:mode==="--control"&&args.length<=1),
	"Expected --control CHECKOUT ROUTE NEW_FILE [ZIP] or --repair CHECKOUT ROUTE NEW_FILE RUN JOB");
const cwd=await realpath(kit),out=resolve(dest),zip=!repair&&args[0]?await realpath(args[0]):null;
process.chdir(cwd);
const product=repair?workshopPackageProduct:corpusCandidate,inputs=await envelopeInputs(cwd,product),hash=v=>sha256(canonicalJson(v));
const ref=await readFile(new URL("../docs/evidence/candidate-226b7fe8/recursive-envelope.json",import.meta.url));
assert.equal(sha256(ref),envelopeReceiptHash);const old=JSON.parse(ref);assert.equal(envelopeReceiptKeys(old).length,4);
const prior=old.records[route],verifier=repair?"c24dee33dc6bc1c0d0577609fdb6c2c83fbadf85":old.producer;
assert.equal(hash(inputs.sources),repair?envelopePins.repairedSources:envelopePins.sources);assert.equal(hash(inputs.review),envelopePins.review);
const ids=repair?{run:Number(args[0]),job:Number(args[1])}:{run:old.hosted.run,job:old.hosted.job};
const steps=["Check out verifier and independent callers","Check out the immutable producer without historical evidence","Verify inputs before installing downstream tools",
	"Install isolated SDK and record tool paths","Run both clean producers and their source-free consumers","Retain ordinary-source packages and observations","Retain reviewed-IR packages and observations"];
const spec={verifier,workflow:"candidate-recursive-envelope.yml",tag:repair?"ci/vo1224-repaired-recursive-envelope/":"ci/vo1224-recursive-envelope/",groups:routes,
	title:"Install and relocate recursive Envelope.tree NuGet and Composer packages",start:"clean NuGet and Composer build and installed recursive Envelope.tree callers",
	finish:"Verified NuGet and Composer recursive Envelope.tree routes: ",steps,uploads:Object.fromEntries(routes.map(r=>[r,["recursive-envelope-"+r+"-"+product+"-",300]]))};
const origin=fetchCandidateTrialOrigin(spec,ids),a=origin.uploads[route],upload={id:a.id,bytes:a.size_in_bytes,digest:a.digest};
if(!repair)assert.deepEqual([origin.comparison,origin.log,origin.hosted,upload],[old.comparison,old.log,old.hosted,prior.upload]);
const temp=await mkdtemp(join(tmpdir(),"lb-stock-envelope-input-"));let config;
try{const author=join(temp,"author");config=await configureEnvelope(cwd,author,route,inputs.review,envelopeTargets);
	assert.equal((await (await inputs.load("src/analyze/lean-project.mjs")).inspectLeanProject(author)).sourceTreeSha256,envelopePins.trees[route]);}
finally{await rm(temp,{recursive:true});}
const nativeImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",phpImage="sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3";
assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,nativeImage);assert.equal(process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE,phpImage);
await withBoundedCandidateArchive(a,zip,300,async root=>{
	await assertTrialNames(root,["handoff","second-handoff","group.json",...passes]);
	const group=await readTrialJson(join(root,"group.json")),bounds=Object.fromEntries(Object.entries(inputs.bounds).map(([h,b])=>[h,sha256(b)]));
	assert.deepEqual(group,{candidate:product,verifier,route,sources:inputs.sources,bounds,tools:group.tools,trials:group.trials});
	if(!repair)assert.deepEqual(group,prior.group);
	const opened=[],trials=[],captures=[],roots=new Set(),dep=await composerDependency(inputs.load);
	for(const [i,pass] of passes.entries()){
		const d=join(root,pass),handoff=join(root,i?"second-handoff":"handoff"),name="package-set-receipt.json",reviewed=route==="reviewed-ir";
		await assertTrialNames(d,[name,name+".sha256","model.json","lean-bridge.exports.json","trial.json",...reviewed?["api.binding-ir.json"]:[]]);
		const pack=await openEnvelopeHandoff(handoff,await readFile(join(d,"model.json")),route,inputs,dep);
		for(const f of [name,name+".sha256"])assert.deepEqual(await readFile(join(d,f)),await readFile(join(handoff,f)));
		assert.deepEqual(await readTrialJson(join(d,"lean-bridge.exports.json")),config);
		if(reviewed)assert.deepEqual(await readTrialJson(join(d,"api.binding-ir.json")),inputs.review);
		const trial=await readTrialJson(join(d,"trial.json")),v=pack.release;assert.deepEqual(trial.release,v);
		const observations=checkEnvelopeClients(route,trial.clients,inputs,group.tools,pack.packages);opened.push(pack);trials.push({trial,observations});
		assert.deepEqual([v.binding,v.contract,v.sourceTree],[prior.release.binding,prior.release.contract,prior.release.sourceTree]);
		if(repair){
			const c=trial.capture;assert.deepEqual(c,{product,route,pass,tree:v.sourceTree,author:c.author,output:c.output,cache:{policy:"off",directory:null},targets:["nuget","php-native"],
				config:hash(config),binding:v.binding,model:v.model,review:reviewed?envelopePins.review:null,runtime:pack.packages.nuget.runtime,receipt:v.receipt,archives:v.archives});
			for(const key of [c.author,c.output]){assert.match(key,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(key));roots.add(key);}captures.push(c);
		}else assert.deepEqual([pack.release,pack.packages,trial.clients],[prior.release,prior.packages,prior.originals[pass]]);
	}
	compareEnvelopePasses(group,origin.builds[route],trials);assert.deepEqual(opened[0],opened[1]);
	const {receipt,release,packages}=opened[1],stock={},handoff=join(root,"second-handoff");
	for(const [profile,{target}] of Object.entries(envelopeHosts)){
		const pkg=receipt.packages.find(p=>p.target===target),[ar]=pkg.artifacts,f=packages[target],file=join(handoff,ar.path),calls={};
		for(const [i,[kind,caller]] of [["original",envelopeCaller(profile,inputs.client[profile],route)],["boundary",inputs.bounds[profile]]].entries()){
			const expected=trials[0].observations[profile].outputs[i][0];assert.equal(sha256(caller),trials[0].observations[profile].callers[i]);
			if(profile==="dotnet"){
				const c=await runNamedNullNuget({load:inputs.load,file,archive:ar.sha256,caller,command:await realpath(process.env.LEAN_BRIDGE_DOTNET),isolated:true},"envelope-"+kind);
				assert.deepEqual([c.api,c.receipt,c.files,c.runtime,c.first,c.relocated],[f.api["lib/net8.0/LeanBridge.Recursive.dll"],f.manifest,f.fileSet,f.runtime,expected,expected]);calls[kind]=c;
			}else{
				const strict=strictFinPhp(caller),sources={weak:sha256(caller),strict:sha256(strict)};const fc=f.composer;
				const c=await reinstallComposer({archive:ar,facts:{inner:fc.manifest,api:fc.api,component:packages.nuget.component,sources}},file,
					{callers:{weak:caller,strict}},{packageReceipt:{name:pkg.name,version:pkg.version},version:group.tools.php.version,stdout:expected},"envelope-"+kind);
				for(const stage of ["installed","relocated"])for(const m of ["strict","weak"])assert.equal(c.observations[stage][m].stdout,expected);calls[kind]={sources,...c};
			}
			console.log(route,profile,kind,"installed by name and relocated");
		}
		stock[profile]=calls;
	}
	envelopePair("dotnet",Object.values(stock.dotnet).map(c=>[c.first,c.relocated]));
	envelopePair("php-native",Object.values(stock["php-native"]).map(c=>["installed","relocated"].map(s=>c.observations[s].weak.stdout)));
	const result=canonicalJson({scope:"stock-installed-recursive-envelope",product,verifier,route,hosted:origin.hosted,upload,comparison:origin.comparison,log:origin.log,
		control:envelopeReceiptHash,group,release,packages,observed:trials[0].observations,captures,stock,phpImage,
		...repair?{originals:Object.fromEntries(trials.map(({trial})=>[trial.pass,trial.clients]))}:{}});
	await writeFile(out,result,{flag:"wx"});console.log(route,sha256(result));
});
