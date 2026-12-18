/** @file Exercise immediate IO and typed EIO on the two unchanged, relocated WIT packages in the original upload. */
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

const [input,output,...extra]=process.argv.slice(2);
assert.ok(input&&output&&!extra.length,"Expected original hosted ZIP and absent output JSON");
const run=promisify(execFile),repo=fileURLToPath(new URL("../",import.meta.url)),zip=await realpath(input);
const wasm=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools";
const baseline=await readFile(join(repo,"docs/evidence/candidate-226b7fe8/wit-exchange.json"));
const baselineHash=sha256(baseline),r=JSON.parse(baseline),upload=await readFile(zip);
assert.equal(baselineHash,"f945019e9fb594a293797f124f4927aa5e056bbcae67d535bb2b02497ce33b04");
assert.equal(upload.length,exchangeUpload.size_in_bytes);assert.equal("sha256:"+sha256(upload),exchangeUpload.digest);
assert.equal((await run(wasm,["--version"])).stdout.trim(),r.tools.wasmTools);
const template=await readFile(join(repo,"tests/fixtures/candidate-wit-exchange/immediate.wat.in"),"utf8");
const stem="workshop-1.0.0-wit-wasi",root=await mkdtemp(join(tmpdir(),"wit-immediate-")),routes={};
const env={PATH: "/no-author-tools",LANG: "C",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"};
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const pkg=r.client.packages[route],stage=join(root,route),sdk=join(root,"moved "+route),app=join(root,"client "+route);
		const base="first/"+route+"/",member=base+"archives/"+stem+".tar.gz",receipt=base+"package-set-receipt.json";
		await run("unzip",["-q",zip,member,receipt,receipt+".sha256","-d",root]);
		const bytes=await readFile(join(root,receipt)),record=JSON.parse(bytes);
		assert.equal(sha256(bytes),pkg.receipt);assert.equal((await readFile(join(root,receipt+".sha256"),"utf8")).trim(),pkg.receipt+"  package-set-receipt.json");
		const archive=join(root,member),compressed=await readFile(archive);
		const [artifact]=record.packages[0].artifacts;
		assert.deepEqual([artifact.path,artifact.bytes,artifact.sha256],["archives/"+stem+".tar.gz",compressed.length,pkg.archive]);
		assert.equal(sha256(compressed),pkg.archive);
		await mkdir(stage);await run("tar",["-xzf",archive,"--no-same-owner","--no-same-permissions","-C",stage]);await rename(join(stage,stem),sdk);
		assert.equal(sha256(await readFile(join(sdk,"share/lean-bridge/binding-ir.json"))),pkg.publicIr);
		const {names,hashes}=await exchangeGuests(repo,join(sdk,"wit"),app,wasm);
		for(const [name,h] of Object.entries(hashes))assert.equal(h,r.client.guests[name]);
		const source=template.replace(/@(OBJECTS|API)@/gu,(_,key)=>names[key]),results={};
		for(const [id,from,to] of [
			["original",null,null]
			, ["wrong-io-message","meter disconnected","meter disconnecteD"]
			, ["wrong-message","host read failed","host read faileD"]
			, ["wrong-import","(result (result u32 (error string)))","(result (result u32 (error u64)))"]
		]){
			if(from)assert.equal(source.split(from).length,2);
			await writeFile(join(app,id+".wat"),from?source.replace(from,()=>to):source,{flag: "wx"});
			await run(wasm,["parse",id+".wat","-o",id+".wasm"],{cwd: app});
			await run(wasm,["validate","--features","all",id+".wasm"],{cwd: app});
			const guest=sha256(await readFile(join(app,id+".wasm")));
			const launch=()=>run(join(sdk,pkg.runner),["owner.wasm","echo.wasm",id+".wasm"],{cwd: app,env,timeout: 60000});
			if(id==="original")
			{
				const {stdout,stderr}=await launch();assert.deepEqual([stdout,stderr],["4294967295\n",""]);
				results[id]={guest,observation: 4294967295};continue;
			}
			await assert.rejects(launch,err=>{
				assert.equal(err.code,1);assert.equal(err.signal,null);assert.equal(err.stdout,"");
				if(id==="wrong-import")
				{
					assert.match(err.stderr,/type mismatch in instance export `mapped`/u);
					assert.match(err.stderr,/expected primitive `u64` found primitive `string`/u);
				}
				else
				{
					assert.match(err.stderr,/code!eq\n[^\n]*code!string/u);
					assert.match(err.stderr,/wasm trap: wasm `unreachable` instruction executed/u);
				}
				results[id]={guest,exit: err.code,diagnostic: err.stderr.trim()};return true;
			});
		}
		// A provider trap is not a declared EIO or a value. Inject it at the first
		// read of 23; keep the published SDK and the entire positive client unchanged.
		const hook=";; @installed-drop-observer@",owner=await readFile(join(app,"owner.wat"),"utf8");
		assert.equal(owner.split(hook).length,2);
		await writeFile(join(app,"trap.wat"),owner.replace(hook,()=>"(if (i32.eq (i32.load (local.get $p)) (i32.const 23)) (then unreachable))"));
		const wit=join(sdk,"wit/deps/objects.wit");
		await run(wasm,["component","embed",wit,"--world","owner","trap.wat","-o","trap.core"],{cwd: app});
		await run(wasm,["component","new","trap.core","-o","trap.wasm"],{cwd: app});
		await run(wasm,["component","targets",wit,"--world","owner","trap.wasm"],{cwd: app});
		await assert.rejects(()=>run(join(sdk,pkg.runner),["trap.wasm","echo.wasm","original.wasm"],{cwd: app,env,timeout: 60000}),err=>{
			assert.equal(err.stdout,"");assert.equal(err.code,1);assert.equal(err.signal,null);
			assert.match(err.stderr,/0:\s*0x[0-9a-f]+ - <unknown>!read\n/u);
			assert.match(err.stderr,/wasm trap: wasm `unreachable` instruction executed/u);
			results["provider-trap"]={diagnostic: err.stderr.trim(),exit: err.code};return true;
		});
		results["provider-trap"].owner=sha256(await readFile(join(app,"trap.wasm")));
		routes[route]={archive: pkg.archive,receipt: pkg.receipt,ir: pkg.publicIr,results};
	}
	assert.deepEqual(routes.ordinary.results,routes.reviewed.results);
	const report={
		schemaVersion: 1
		, scope: "installed-wit-immediate-effects"
		, candidate: r.candidate
		, baseline: baselineHash
		, upload: exchangeUpload.digest
		, fixture: sha256(template)
		, replay: sha256(await readFile(fileURLToPath(import.meta.url)))
		, routes
	};
	await writeFile(resolve(output),canonicalJson(report),{flag: "wx"});
} finally
{await rm(root,{recursive: true,force: true});}
