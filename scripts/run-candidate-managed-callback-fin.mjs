/** @file Execute the frozen managed callback Fin consumer unchanged twice and retain each route's complete original release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {basename,dirname,join,resolve} from "node:path";
import {mkdir,mkdtemp,open,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {managedCallbackFinInputs,finHosts,finRoutes,finTest,finTitle,checkManagedCallbackFinRoute} from "./lib/candidate-managed-callback-fin.mjs";

const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout&&dest&&!rest.length);const cwd=await realpath(checkout),source=await managedCallbackFinInputs(cwd),root=resolve(dest),hash=v=>sha256(canonicalJson(v));
const {authors,inputs,callers,contract}=source,settings={candidate,authors,inputs,callers,contract};
const testBytes=await readFile(join(cwd,finTest));assert.equal(sha256(testBytes),inputs[finTest]);
const stage=async(scratch,record)=>{
	const dir=join(scratch,"tests"),helpers=join(dir,"helpers"),target=join(dir,basename(finTest)),name="type-corpus-jvm-tools.mjs";
	await mkdir(helpers,{recursive:true});await symlink(join(cwd,"src"),join(scratch,"src"),"dir");await writeFile(target,testBytes,{flag:"wx"});
	const links=[...testBytes.toString().matchAll(/from ["']\.\/helpers\/([\w-]+\.mjs)["']/gu)].map(m=>m[1]);assert.equal(links.filter(f=>f===name).length,1);
	for(const f of new Set(links.filter(f=>f!==name)))await symlink(join(cwd,"tests/helpers",f),join(helpers,f));
	const uri=JSON.stringify(pathToFileURL(join(cwd,"tests/helpers",name)).href);
	await writeFile(join(helpers,name),[
		"import {prepareJvmCorpusDependencies as prepare} from "+uri+";",
		"import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {basename,dirname,join} from 'node:path';import {readFile,writeFile} from 'node:fs/promises';",
		"export async function prepareJvmCorpusDependencies(options){const d=await prepare(options),route=basename(dirname(options.directory));assert.ok(['ordinary','reviewed'].includes(route));assert.equal(d.archive,'maven-plugin-closure.tar.gz');",
		"assert.equal(createHash('sha256').update(await readFile(join(options.handoff,d.archive))).digest('hex'),d.sha256);await writeFile(join("+JSON.stringify(record)+",route+'-maven.json'),JSON.stringify(d),{flag:'wx'});return d;}",""
	].join("\n"),{flag:"wx"});return target;
};
const scratch=await mkdtemp(join(tmpdir(),"lb-managed-callback-fin-"));
try{
	if(dest==="--preflight"){
		const target=await stage(scratch,scratch);assert.deepEqual(await readFile(target),testBytes);
		// Import the staged acceptance unarmed. No SDK, registry, build, or consumer execution here.
		const env={...process.env};delete env.LEAN_BRIDGE_CALLBACK_FIN_REMAINING_PROFILES;
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^remaining callback Fin mappings",target],{cwd,env,encoding:"utf8"});
		checkCorpusTap(tap,"remaining callback Fin mappings separate host profiles from build aliases");
		console.log(JSON.stringify({authors,inputs:hash(inputs),callers,contract}));
	}else{
		const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);await mkdir(root);
		const {checkCallbackFinRemainingReport}=await source.load("tests/helpers/callback-fin-remaining-ci.mjs"),{verifyCallbackFinRetainedPackages}=await source.load("tests/helpers/callback-fin-retained-packages.mjs");
		const trials=[];for(const pass of ["first","second"]){
			const folder=join(root,pass),trial=join(scratch,pass);await mkdir(folder);await mkdir(trial);
			const target=await stage(trial,folder),output=join(folder,"report.json"),tapPath=join(folder,"run.tap"),tap=await open(tapPath,"wx");
			console.log("Managed callback Fin "+pass+" started");try{
				execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+finTitle+"$",target],{cwd,env:{...process.env,TMPDIR:trial,LEAN_BRIDGE_CALLBACK_FIN_REMAINING_PROFILES:finHosts.join(","),LEAN_BRIDGE_CALLBACK_FIN_REMAINING_OUTPUT:output},stdio:["ignore",tap.fd,tap.fd]});
			}catch(err){console.error((await readFile(tapPath,"utf8")).slice(-6000));throw err;}finally{await tap.close();}
			const raw=await readFile(output),report=JSON.parse(raw),tapBytes=await readFile(tapPath);assert.equal(raw.toString(),canonicalJson(report));checkCorpusTap(tapBytes.toString(),finTitle);
			checkCallbackFinRemainingReport(report,finHosts);await verifyCallbackFinRetainedPackages(folder,report);
			const packs={},closures={};for(const route of finRoutes){
				const d=JSON.parse(await readFile(join(folder,route+"-maven.json")));assert.equal(d.archive,"maven-plugin-closure.tar.gz");
				assert.deepEqual(report.reports.filter(r=>r.route===route&&["java","kotlin"].includes(r.profile)).map(r=>r.dependencyClosureSha256),[d.sha256,d.sha256]);
				for(const [p,h] of Object.entries({"org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar":"65d12d85a3b865c160db9147851712a64b10dadd68b22eea22a95bf8a8670dca","org/jetbrains/annotations/13.0/annotations-13.0.jar":"ace2a10dc8e2d5fd34925ecac03e4988b2c0f851650c94b8cef49ba1bd111478"}))assert.equal(d.files[p].sha256,h);
				closures[route]=hash(d);packs[route]=await checkManagedCallbackFinRoute(join(folder,"evidence",route,"handoff"),route,report,source);
				console.log(pass+" "+route+" checked installed Fin packages "+hash(packs[route]));
			}
			assert.notEqual(packs.ordinary.tree,packs.reviewed.tree);assert.notEqual(packs.ordinary.receipt,packs.reviewed.receipt);
			if(trials.length)assert.deepEqual(packs,trials[0].packs,"The independent releases differ");
			trials.push({pass,packs,closures,tap:sha256(tapBytes),report:sha256(raw),retained:sha256(await readFile(join(folder,"retained-packages.json")))});
			source.clean();
		}
		const comparison=canonicalJson({schemaVersion:1,...settings,verifier,trials});await writeFile(join(root,"comparison.json"),comparison,{flag:"wx"});console.log("Managed callback Fin verified "+sha256(comparison));
	}
}finally{await rm(scratch,{recursive:true});}
