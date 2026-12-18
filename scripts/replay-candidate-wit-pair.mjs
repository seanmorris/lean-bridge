/** @file Run public Meters byte and natural-number contracts through the two authenticated shipped launchers. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {promisify} from "node:util";
import {witCoreInterface} from "../src/backends/wit/application-operations.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {meterUpload} from "./lib/candidate-wit-meters-replay.mjs";

const [input,output,...extra]=process.argv.slice(2);
assert.ok(input&&output&&!extra.length,"Expected the original Meters ZIP and an absent output filename");
const run=promisify(execFile),zip=await realpath(input);
const baseline=await readFile(new URL("../docs/evidence/candidate-226b7fe8/wit-meters.json",import.meta.url));
const baselineHash=sha256(baseline);assert.equal(baselineHash,"d7d4085675bdb749d1525b1a6ddacfcdcbdf1f72e1599f04850a14c2c773f733");
const r=JSON.parse(baseline),digest=sha256(await readFile(zip));assert.equal("sha256:"+digest,meterUpload.digest);
const template=await readFile(new URL("../tests/fixtures/candidate-wit-meters/pair-values.wat.in",import.meta.url),"utf8");
const owner=await readFile(new URL("../tests/fixtures/static-host-workers/guest-box.wat.in",import.meta.url),"utf8");
const tool=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools",version=(await run(tool,["--version"])).stdout.trim();assert.equal(version,r.tools.wasmTools);
const hex=bytes=>[...bytes].map(x=>"\\"+x.toString(16).padStart(2,"0")).join("");
const words=xs=>{const b=Buffer.alloc(xs.length*4);xs.forEach((x,i)=>b.writeUInt32LE(x,i*4));return hex(b);};
const split=n=>{
	const xs=[];
	while(n>0n)
	{
		xs.push(Number(n&0xffffffffn));n>>=32n;
	}
	return xs;
};
const inputs=[
	["empty",[],0n],["carry64",[0,127,128,255],(1n<<64n)-1n]
	, ["wide",[255,0,1,0,255],(1n<<193n)+(0xaabbccddn<<64n)+5n]
];
const mismatches=[
	["sample-sign","%sample: func() -> list<u8>","%sample: func() -> list<s8>"]
	, ["input-sign","%bytes: list<u8>","%bytes: list<s8>"]
];
const stem="workshop-1.0.0-wit-wasi",root=await mkdtemp(join(tmpdir(),"wit-pair-values-")),routes={};
const env={PATH: "/no-author-tools",LANG: "C",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"};
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const ref=r.routes[route],stage=join(root,route),sdk=join(root,"moved "+route),app=join(root,"consumer "+route);
		const member="first/"+route+"/archives/"+stem+".tar.gz";
		await run("unzip",["-q",zip,member,"-d",root]);const arc=join(root,member);
		assert.equal(sha256(await readFile(arc)),ref.archive);
		await mkdir(stage);await mkdir(app);
		await run("tar",["-xzf",arc,"--no-same-owner","--no-same-permissions","-C",stage]);await rename(join(stage,stem),sdk);
		const ir=JSON.parse(await readFile(join(sdk,"share/lean-bridge/binding-ir.json")));
		const field=(type,name)=>ir.types.find(t=>t.id==="lean:Meters."+type).fields.find(f=>f.name===name).type;
		const byte={kind: "primitive",name: "bytes"},nat={kind: "primitive",name: "nat"};
		assert.deepEqual([field("Pair","sample"),field("Pair","sequence"),field("Reading","held"),field("Reading","spare_bytes")],[byte,nat,byte,byte]);
		const duplicate=ir.declarations.find(d=>d.id==="lean:Meters.duplicateSample");
		assert.deepEqual([duplicate.parameters[1].type,duplicate.result.type],[byte,{kind: "named",id: "lean:Meters.Reading"}]);
		const wit=join(sdk,"wit"),objects=join(wit,"deps/objects.wit");
		const [,namespace]=/^package ([^;]+)@1\.0\.0;/u.exec(await readFile(objects,"utf8")),iface=witCoreInterface(namespace+"/objects@1.0.0");
		const compile=async(id,src,world,worldName)=>{
			await writeFile(join(app,id+".wat"),src,{flag: "wx"});
			await run(tool,["component","embed",world,"--world",worldName,id+".wat","-o",id+".core"],{cwd: app});
			await run(tool,["component","new",id+".core","-o",id+".wasm"],{cwd: app});
			await run(tool,["component","targets",world,"--world",worldName,id+".wasm"],{cwd: app});
			return sha256(await readFile(join(app,id+".wasm")));
		};
		assert.equal(await compile("objects",owner.replaceAll("@IFACE@",iface),objects,"owner"),r.client.guests.objects);
		const cases={};
		for(const [id,buf,value] of [...inputs,["noncanonical",[9],1n],["canonical-one",[9],1n],...mismatches.map(([s])=>[s,[],0n])])
		{
			const limbs=split(value),next=split(value+1n);
			if(id==="noncanonical")limbs.push(0);
			const vars={
				OBJECTS: iface
				, BYTES: hex(buf)
				, LIMBS: words(limbs)
				, APPENDED: hex([...buf,255])
				, INCREMENTED: words(next)
				, N: buf.length
				, L: limbs.length
				, "NEXT-N": buf.length+1
				, "NEXT-L": next.length
				, "LIMB-BYTES": limbs.length*4
			};
			// If the constructor accepts a trailing zero, return its observed length and low limb. Do not turn acceptance into a guest trap.
			const observer="(call $sequence (local.get $p) (i32.const 0)) (local.set $out (i32.add (i32.mul (i32.const 1000) (i32.load (i32.const 4))) (i32.load (i32.load (i32.const 0))))) (call $free (local.get $p)) (call $drop (local.get $b)) (return (i64.extend_i32_u (local.get $out)))";
			const src=template.replace(";; @POST-CONSTRUCTOR@",id==="noncanonical"?()=>observer:"").replace(/@([A-Z-]+)@/gu,(_,k)=>{assert.ok(Object.hasOwn(vars,k));return String(vars[k]);});
			const mismatch=mismatches.find(x=>x[0]===id);
			let world=wit;
			if(mismatch)
			{
				world=join(app,"wit-"+id);await cp(wit,world,{recursive: true});
				const api=join(world,"api.wit"),text=await readFile(api,"utf8");assert.equal(text.split(mismatch[1]).length,2);
				await writeFile(api,text.replace(mismatch[1],mismatch[2]));
			}
			const guest=await compile(id,src,world,"application");
			let result;
			try
			{
				const {stdout,stderr}=await run(join(sdk,"bin/workshop-run"),["objects.wasm",id+".wasm"],{cwd: app,env,timeout: 60000});
				assert.equal(stderr,"");assert.match(stdout,/^\d+\n$/u);result={value: Number(stdout.trim())};
			}
			catch(err)
			{
				if(!Number.isInteger(err.code)||err.signal!==null||err.stdout!=="")throw err;
				result={exit: err.code,diagnostic: err.stderr.trim()};
			}
			if(mismatch)
			{
				assert.equal(result.exit,1,JSON.stringify(result));
				assert.ok(result.diagnostic.includes(id==="sample-sign"?"type mismatch in instance export `[method]pair.sample`\ntype mismatch with result type":"type mismatch in instance export `duplicate-sample`\ntype mismatch in function parameter `bytes`"));
				assert.match(result.diagnostic,/expected primitive `s8` found primitive `u8`/u);
			}
			else if(id==="noncanonical")
			{
				assert.equal(result.exit,1,JSON.stringify(result));assert.match(result.diagnostic,/invalid WIT argument or conversion limit: lb-pair-make/u);
			}
			else assert.deepEqual(result,{value: (buf.length+1)*100+next.length},JSON.stringify(result));
			cases[id]={guest,...result};
		}
		routes[route]={archive: ref.archive,receipt: ref.receipt,cases};
	}
	assert.deepEqual(routes.ordinary.cases,routes.reviewed.cases);
	const report={
		schemaVersion: 1
		, scope: "relocated-wit-meter-values"
		, candidate: r.candidate
		, upload: digest
		, baseline: baselineHash
		, source: sha256(template)
		, wasmTools: version
		, routes
	};
	await writeFile(resolve(output),canonicalJson(report),{flag: "wx"});
}
finally
{
	await rm(root,{recursive: true,force: true});
}
