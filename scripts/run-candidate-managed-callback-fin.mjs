/** @file Execute the frozen managed callback Fin consumer unchanged twice and retain each route's complete original release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {basename,join,resolve} from "node:path";
import {mkdir,mkdtemp,open,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {managedCallbackFinInputs,finHosts,finRoutes,checkManagedCallbackFinRoute} from "./lib/candidate-managed-callback-fin.mjs";
import {callbackJvmLibraries,checkCallbackMavenMirror,localCallbackMavenTools} from "./lib/candidate-callback-maven-mirror.mjs";
import {stageIndependentSubtypeHelper} from "./lib/candidate-independent-subtype.mjs";
import {checkWitCallbackRoute} from "./lib/candidate-wit-checked-callbacks.mjs";

const args=process.argv.slice(2),repair=args.at(-1)==="--repair";if(repair)args.pop();
const [checkout,dest,kind="fin",delivery="managed",...rest]=args;assert.ok(checkout&&dest&&!rest.length);
const candidate=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout),source=await managedCallbackFinInputs(cwd,kind,delivery,repair),root=resolve(dest),hash=v=>sha256(canonicalJson(v));
const wit=delivery==="wit",hosts=wit?["wit-wasi"]:finHosts,cohort=wit?"WIT":"Managed";
const {test: finTest,title: finTitle,label,mapping}=source.spec,envKey="LEAN_BRIDGE_CALLBACK_"+kind.toUpperCase()+"_REMAINING_",sub=kind==="subtype";
const {authors,inputs,callers,contract}=source,settings={candidate,authors,inputs,callers,contract};
const testBytes=await readFile(join(cwd,finTest));assert.equal(sha256(testBytes),inputs[finTest]);
const stage=async(scratch,record)=>{
	const dir=join(scratch,"tests"),helpers=join(dir,"helpers"),target=join(dir,basename(finTest)),name=wit?"callback-subtype-wit-install.mjs":"type-corpus-jvm-tools.mjs";
	await mkdir(helpers,{recursive: true});await symlink(join(cwd,"src"),join(scratch,"src"),"dir");await writeFile(target,testBytes,{flag: "wx"});
	const links=[...testBytes.toString().matchAll(/from ["']\.\/helpers\/([\w-]+\.mjs)["']/gu)].map(m=>m[1]);assert.equal(links.filter(f=>f===name).length,1);
	const subHelper="callback-subtype-fixture.mjs";
	for(const f of new Set(links.filter(f=>f!==name&&!(sub&&f===subHelper))))await symlink(join(cwd,"tests/helpers",f),join(helpers,f));
	if(sub)
	{
		assert.equal(links.filter(f=>f===subHelper).length,1);
		await stageIndependentSubtypeHelper(cwd,join(helpers,subHelper),source.review);
	}
	if(wit)
	{
		const original=f=>JSON.stringify(pathToFileURL(join(cwd,"tests/helpers",f)).href);
		await writeFile(join(helpers,name),[
			"import {closeCallbackSubtypeWit as close} from "+original(name)+";"
			, "import {copiedCleanEnvironment,runCopied} from "+original("copied-fixture-install.mjs")+";"
			, "import {observeWitCallback} from "+JSON.stringify(new URL("./lib/candidate-wit-checked-callbacks.mjs",import.meta.url).href)+";"
			, "import {writeFile} from 'node:fs/promises';import {join} from 'node:path';"
			, "export async function closeCallbackSubtypeWit(o){const result=await close(o);const trace=await observeWitCallback(o,runCopied,copiedCleanEnvironment,"+JSON.stringify(kind)+");"
			, "await writeFile(join("+JSON.stringify(record)+",trace.route+'-runtime.json'),JSON.stringify(trace),{flag:'wx'});return result;}"
			, ""
		].join("\n"),{flag: "wx"});
		return target;
	}
	// Stage only the author-side resolver. All original consumer imports are
	// real paths into the unmodified candidate, including their offline Maven helper.
	const seed=dest==="--preflight"?join(scratch,"mirror"):await checkCallbackMavenMirror(process.env.LEAN_BRIDGE_CALLBACK_MAVEN_MIRROR);
	const boot=join(helpers,"author-maven-tools.mjs"),originalTools=await readFile(join(cwd,"tests/helpers",name),"utf8");
	assert.equal(sha256(originalTools),inputs["tests/helpers/"+name]);
	await symlink(join(cwd,"scripts"),join(scratch,"scripts"),"dir");
	await writeFile(boot,localCallbackMavenTools(originalTools,seed),{flag: "wx"});
	const uri=JSON.stringify(pathToFileURL(boot).href);
	await writeFile(join(helpers,name),[
		"import {prepareJvmCorpusDependencies as prepare} from "+uri+";"
		, "import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {basename,dirname,join} from 'node:path';import {readFile,writeFile} from 'node:fs/promises';"
		, "export async function prepareJvmCorpusDependencies(options){const d=await prepare(options),route=basename(dirname(options.directory));assert.ok(['ordinary','reviewed'].includes(route));assert.equal(d.archive,'maven-plugin-closure.tar.gz');"
		, "assert.equal(createHash('sha256').update(await readFile(join(options.handoff,d.archive))).digest('hex'),d.sha256);await writeFile(join("+JSON.stringify(record)+",route+'-maven.json'),JSON.stringify(d),{flag:'wx'});return d;}"
		, ""
	].join("\n"),{flag: "wx"});return target;
};
const scratch=await mkdtemp(join(tmpdir(),"lb-managed-callback-fin-"));
try
{
	if(dest==="--preflight")
	{
		const target=await stage(scratch,scratch);assert.deepEqual(await readFile(target),testBytes);
		// Import the staged acceptance unarmed. No SDK, registry, build, or consumer execution here.
		const env={...process.env};delete env[envKey+"PROFILES"];
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+mapping+"$",target],{cwd,env,encoding: "utf8"});
		checkCorpusTap(tap,mapping);
		if(sub)
		{
			const adapter=await import(pathToFileURL(join(scratch,"tests/helpers/callback-subtype-fixture.mjs")));
			assert.equal(hash(adapter.callbackSubtypeReviewedIr(source.review)),authors.reviewed.review);
			const changed=structuredClone(source.review);changed.declarations.pop();assert.throws(()=>adapter.callbackSubtypeReviewedIr(changed));
		}
		console.log(JSON.stringify({authors,inputs: hash(inputs),callers,contract}));
	}else
	{
		const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);await mkdir(root);
		const checker=await source.load("tests/helpers/callback-"+kind+"-remaining-ci.mjs"),retention=await source.load("tests/helpers/callback-"+kind+"-retained-packages.mjs");
		const trials=[];for(const pass of ["first","second"])
		{
			const folder=join(root,pass),trial=join(scratch,pass);await mkdir(folder);await mkdir(trial);
			const target=await stage(trial,folder),output=join(folder,"report.json"),tapPath=join(folder,"run.tap"),tap=await open(tapPath,"wx");
			console.log(cohort+" callback "+label+" "+pass+" started");try
			{
				execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+finTitle+"$",target],{cwd,env: {...process.env,TMPDIR: trial,[envKey+"PROFILES"]: hosts.join(","),[envKey+"OUTPUT"]: output},stdio: ["ignore",tap.fd,tap.fd]});
			}catch(err)
			{console.error((await readFile(tapPath,"utf8")).slice(-6000));throw err;}finally
			{await tap.close();}
			const raw=await readFile(output),report=JSON.parse(raw),tapBytes=await readFile(tapPath);assert.equal(raw.toString(),canonicalJson(report));checkCorpusTap(tapBytes.toString(),finTitle);
			if(sub)checker.callbackSubtypeRemainingVerification(candidate,hosts,tapBytes.toString(),report);else checker.checkCallbackFinRemainingReport(report,hosts);
			await retention["verifyCallback"+label+"RetainedPackages"](folder,report);
			const packs={},closures={},traces={};for(const route of finRoutes)
			{
				if(wit)
				{
					const bytes=await readFile(join(folder,route+"-runtime.json"));traces[route]=sha256(bytes);
					packs[route]=await checkWitCallbackRoute(join(folder,"evidence",route,"handoff"),kind,route,report,JSON.parse(bytes),source);
					console.log(pass+" "+route+" installed WIT "+label+" package "+hash(packs[route]));continue;
				}
				const d=JSON.parse(await readFile(join(folder,route+"-maven.json")));assert.equal(d.archive,"maven-plugin-closure.tar.gz");
				assert.deepEqual(report.reports.filter(r=>r.route===route&&["java","kotlin"].includes(r.profile)).map(r=>r.dependencyClosureSha256),[d.sha256,d.sha256]);
				for(const [p,h] of Object.entries(callbackJvmLibraries))assert.equal(d.files[p].sha256,h);
				assert.ok(!Object.keys(d.files).some(p=>p.startsWith("org/leanbridge/")));
				closures[route]=hash(d);packs[route]=await checkManagedCallbackFinRoute(join(folder,"evidence",route,"handoff"),route,report,source);
				console.log(pass+" "+route+" checked installed "+label+" packages "+hash(packs[route]));
			}
			assert.notEqual(packs.ordinary.tree,packs.reviewed.tree);assert.notEqual(packs.ordinary.receipt,packs.reviewed.receipt);
			if(!wit)assert.equal(closures.ordinary,closures.reviewed,"Author routes resolved different third-party prerequisites");
			if(trials.length)
			{assert.deepEqual(packs,trials[0].packs,"The independent releases differ");if(!wit)assert.deepEqual(closures,trials[0].closures);}
			trials.push({pass,packs,...wit?{traces}:{closures},tap: sha256(tapBytes),report: sha256(raw),retained: sha256(await readFile(join(folder,"retained-packages.json")))});
			source.clean();
		}
		const comparison=canonicalJson({schemaVersion: 1,...settings,verifier,trials});await writeFile(join(root,"comparison.json"),comparison,{flag: "wx"});console.log(cohort+" callback "+label+" verified "+sha256(comparison));
	}
}finally
{await rm(scratch,{recursive: true});}
