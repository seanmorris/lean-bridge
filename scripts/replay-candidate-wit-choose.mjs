/** @file Exercise the shipped Workshop.choose ABI using original and differently typed WIT applications. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {exchangeGuests} from "./lib/candidate-wit-exchange-guests.mjs";
import {exchangeUpload} from "./lib/candidate-wit-exchange-origin.mjs";
import {checkChooseRejection} from "./lib/candidate-wit-choose.mjs";

const [input,output,...extra]=process.argv.slice(2);
assert.ok(input&&output&&!extra.length,"Expected original hosted ZIP and absent output JSON");
const run=promisify(execFile),repo=fileURLToPath(new URL("../",import.meta.url)),zip=await realpath(input);
const wasm=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools",rfile="docs/evidence/candidate-226b7fe8/wit-exchange.json";
const baseline=await readFile(join(repo,rfile)),baselineHash=sha256(baseline);
assert.equal(baselineHash,"f945019e9fb594a293797f124f4927aa5e056bbcae67d535bb2b02497ce33b04");
const r=JSON.parse(baseline),digest=sha256(await readFile(zip));
assert.equal("sha256:"+digest,exchangeUpload.digest);
const template=await readFile(join(repo,"tests/fixtures/candidate-wit-exchange/application.wat.in"),"utf8");
assert.equal(sha256(template),r.client.client);
const stem="workshop-1.0.0-wit-wasi",root=await mkdtemp(join(tmpdir(),"wit-choose-")),routes={};
const env={PATH: "/no-author-tools",LANG: "C",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"};
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const pkg=r.client.packages[route],stage=join(root,route),sdk=join(root,"moved "+route),app=join(root,"client "+route);
		const member="first/"+route+"/archives/"+stem+".tar.gz";
		await run("unzip",["-q",zip,member,"-d",root]);const archive=join(root,member);
		assert.equal(sha256(await readFile(archive)),pkg.archive);
		await mkdir(stage);await run("tar",["-xzf",archive,"--no-same-owner","--no-same-permissions","-C",stage]);
		await rename(join(stage,stem),sdk);
		const bytes=await readFile(join(sdk,"share/lean-bridge/binding-ir.json"));assert.equal(sha256(bytes),pkg.publicIr);
		const decls=JSON.parse(bytes).declarations.filter(d=>d.id==="lean:Workshop.choose");assert.equal(decls.length,1);
		const [d]=decls;assert.deepEqual([d.parameters.map(p=>[p.name,p.type]),d.result.type,d.resultMode,d.failure.mode],[
			[["box",{kind: "named",id: "host:meter.Box"}],["yes",{kind: "primitive",name: "bool"}]]
			, {kind: "apply",constructor: "result",arguments: [{kind: "named",id: "host:meter.Box"},{kind: "primitive",name: "uint32"}]}
			, "value"
			, "none"]);
		const {names,hashes}=await exchangeGuests(repo,join(sdk,"wit"),app,wasm);
		for(const [n,v] of Object.entries(hashes))assert.equal(v,r.client.guests[n]);
		const source=template.replace(/@(OBJECTS|CALLS|API|TASKS)@/gu,(_,key)=>names[key]).replaceAll("@LEVEL@","0");
		const results={};
		for(const [id,from,to] of [
			["original",null,null]
			, ["wrong-boolean",'(param "yes" bool)','(param "yes" u32)']
			, ["wrong-error","(result (own $ab) (error u32))","(result (own $ab) (error s32))"]
		]){
			if(from)assert.equal(source.split(from).length,2);
			await writeFile(join(app,id+".wat"),from?source.replace(from,()=>to):source);
			await run(wasm,["parse",id+".wat","-o",id+".wasm"],{cwd: app});
			await run(wasm,["validate","--features","all",id+".wasm"],{cwd: app});
			const guest=sha256(await readFile(join(app,id+".wasm")));
			const launch=()=>run(join(sdk,pkg.runner),["owner.wasm","echo.wasm",id+".wasm"],{cwd: app,env,timeout: 60000});
			if(id==="original")
			{
				assert.equal(guest,r.client.guests["exchange-0"]);
				const {stdout,stderr}=await launch();assert.deepEqual([stdout,stderr],["101\n",""]);
				results[id]={guest,observation: 101};continue;
			}
			await assert.rejects(launch,err=>{
				assert.equal(err.signal,null);assert.ok(Number.isInteger(err.code)&&err.code!==0);assert.equal(err.stdout,"");
				checkChooseRejection(id,err.stderr);
				results[id]={guest,exit: err.code,diagnostic: err.stderr.trim()};return true;
			});
		}
		routes[route]={archive: pkg.archive,receipt: pkg.receipt,ir: pkg.publicIr,results};
	}
	assert.deepEqual(routes.ordinary.results,routes.reviewed.results);
	await writeFile(resolve(output),canonicalJson({schemaVersion: 1,scope: "installed-wit-choose",candidate: r.candidate,baseline: baselineHash,upload: digest,routes}),{flag: "wx"});
} finally
{await rm(root,{recursive: true,force: true});}
