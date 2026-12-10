/** @file Exercise the public Lean closure returned by both installed Meters packages, without using the author checkout. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {promisify} from "node:util";
import {witCoreInterface} from "../src/backends/wit/application-operations.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {meterUpload} from "./lib/candidate-wit-meters-replay.mjs";
import {deploymentFileHash} from "./lib/candidate-deployment-digest.mjs";

const [input,output,...extra]=process.argv.slice(2);assert.ok(input&&output&&!extra.length,"Expected original Meters ZIP and unused receipt path");
const run=promisify(execFile),zip=await realpath(input),tool=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools";
const bytes=await readFile(new URL("../docs/evidence/candidate-226b7fe8/wit-meters.json",import.meta.url));
const baseline=sha256(bytes);assert.equal(baseline,"d7d4085675bdb749d1525b1a6ddacfcdcbdf1f72e1599f04850a14c2c773f733");
const origin=JSON.parse(bytes);assert.equal("sha256:"+await deploymentFileHash(zip),meterUpload.digest);
const wasmTools=(await run(tool,["--version"])).stdout.trim();assert.equal(wasmTools,origin.tools.wasmTools);
const source=await readFile(new URL("../tests/fixtures/candidate-wit-meters/closure-lifecycle.wat.in",import.meta.url),"utf8");
const provider=await readFile(new URL("../tests/fixtures/static-host-workers/guest-box.wat.in",import.meta.url),"utf8");
const predicate="(call $eq (local.get $hi) (i32.const 23))",closed="(call $eq (i32.load8_u (i32.const 4)) (i32.const 0))";
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b);};
const fixes={
	"wrong-closure": ["-> result<own<%select-meter-function>, string>","-> result<own<%reading>, string>"]
	, "wrong-argument": ["invoke: func(%value: bool)","invoke: func(%value: u32)"]
};
const root=await mkdtemp(join(tmpdir(),"meters-closure-")),routes={};
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const ref=origin.routes[route],stage=join(root,route),sdk=join(root,"moved "+route),app=join(root,"consumer "+route);
		const stem="workshop-1.0.0-wit-wasi",base="first/"+route+"/",member=base+"archives/"+stem+".tar.gz",rec=base+"package-set-receipt.json";
		await run("unzip",["-q",zip,member,rec,"-d",root]);assert.equal(await deploymentFileHash(join(root,rec)),ref.receipt);
		assert.equal(await deploymentFileHash(join(root,member)),ref.archive);
		await mkdir(stage);await mkdir(app);await run("tar",["-xzf",join(root,member),"--no-same-owner","--no-same-permissions","-C",stage]);
		await rename(join(stage,stem),sdk);await rm(join(root,"first",route),{recursive: true});
		const irBytes=await readFile(join(sdk,"share/lean-bridge/binding-ir.json")),ir=JSON.parse(irBytes);
		const d=ir.declarations.find(x=>x.id==="lean:Meters.selectMeter"),fn=ir.types.find(x=>x.id===d.result.type.id);
		assert.deepEqual([d.result.ownership,fn.kind,fn.representation,fn.callable.invocation],["lease","callback","identity","many"]);
		assert.deepEqual([fn.source.producer,fn.source.declaration],["lean","Meters.selectMeter"]);
		assert.deepEqual(fn.callable.parameters.map(x=>x.type),[{kind: "primitive",name: "bool"}]);assert.equal(fn.callable.result.type.id,"host:meter.Box");
		const wit=join(sdk,"wit"),objects=join(wit,"deps/objects.wit"),api=await readFile(join(wit,"api.wit"),"utf8");
		assert.match(api,/resource %select-meter-function \{ invoke: func\(%value: bool\).*close: func\(\);/u);
		const iface=witCoreInterface(/^package ([^;]+)@1\.0\.0;/u.exec(await readFile(objects,"utf8"))[1]+"/objects@1.0.0");
		const compile=async(id,src,world,worldName)=>{
			await writeFile(join(app,id+".wat"),src,{flag: "wx"});
			for(const args of [["component","embed",world,"--world",worldName,id+".wat","-o",id+".core"],["component","new",id+".core","-o",id+".wasm"],["component","targets",world,"--world",worldName,id+".wasm"]])
				await run(tool,args,{cwd: app});
			return deploymentFileHash(join(app,id+".wasm"));
		};
		assert.equal(await compile("objects",provider.replaceAll("@IFACE@",iface),objects,"owner"),origin.client.guests.objects);
		const cases={};
		for(const id of ["captured","wrong-value","wrong-closed",...Object.keys(fixes)])
		{
			const src=id==="wrong-value"?replace(source,predicate,"(call $eq (local.get $hi) (i32.const 19))"):id==="wrong-closed"?replace(source,closed,"(call $eq (i32.load8_u (i32.const 4)) (i32.const 1))"):source;
			let world=wit;
			if(fixes[id])
			{
				world=join(app,"wit-"+id);await cp(wit,world,{recursive: true});await writeFile(join(world,"api.wit"),replace(api,...fixes[id]));
			}
			const guest=await compile(id,src.replaceAll("@OBJECTS@",iface),world,"application");
			const launch=()=>run(join(sdk,"bin/workshop-run"),["objects.wasm",id+".wasm"],{cwd: app,env: {PATH: "/no-author-tools",LANG: "C",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"},timeout: 30000});
			if(id==="captured")
			{
				const {stdout,stderr}=await launch();assert.equal(stderr,"");assert.equal(stdout,((23n<<32n)|19n)+"\n");
				cases[id]={guest,output: stdout.trim()};
			}
			else await assert.rejects(launch,e=>{
				assert.deepEqual([e.code,e.signal,e.stdout],[1,null,""]);
				const diagnostic=e.stderr.trim();
				if(fixes[id])
				{
					const markers=id==="wrong-closure"?["type mismatch in instance export `select-meter`","type mismatch with result type","resource types are not the same"]:["type mismatch in instance export `[method]select-meter-function.invoke`","expected primitive `u32` found primitive `bool`"];
					for(const m of markers)assert.ok(diagnostic.includes(m),diagnostic);
				}
				else assert.match(diagnostic,/wasm trap: wasm `unreachable` instruction executed/u);
				cases[id]={guest,exit: e.code,diagnostic};return true;
			});
		}
		routes[route]={archive: ref.archive,receipt: ref.receipt,ir: sha256(irBytes),cases};
	}
	assert.deepEqual(routes.ordinary.cases,routes.reviewed.cases);
	await writeFile(resolve(output),canonicalJson({schemaVersion: 1,scope: "relocated-returned-lean-closure",candidate: origin.candidate,baseline,upload: meterUpload.digest,wasmTools,source: sha256(source),routes}),{flag: "wx"});
}
finally
{await rm(root,{recursive: true,force: true});}
