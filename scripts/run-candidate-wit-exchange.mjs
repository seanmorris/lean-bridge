/** @file Call both valid callback providers with equal-valued, distinct guest objects from a moved Workshop installation. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopProduct} from "./lib/wit-object-product.mjs";
import {exchangeGuests} from "./lib/candidate-wit-exchange-guests.mjs";
import {workshopEffects} from "./lib/successor-workshop-effects.mjs";

const [checkout,input,output,mode,...extra]=process.argv.slice(2),product=workshopProduct(mode==="--frozen-effects-control"?undefined:mode);
assert.ok(checkout && input && output && !extra.length);
const candidate=await realpath(checkout),handoffs=await realpath(input),report=resolve(output),run=promisify(execFile);
const git=async(...args)=>(await run("git",args,{cwd: candidate})).stdout;
assert.equal((await git("rev-parse","HEAD")).trim(),product);
assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
process.chdir(candidate);
const helper=file=>import(pathToFileURL(join(candidate,"tests/helpers",file)));
const {readClosedPackageTarGz}=await helper("closed-package-tar.mjs");
const fixture=name=>new URL("../tests/fixtures/candidate-wit-exchange/"+name,import.meta.url);
const template=await readFile(fixture("application.wat.in"),"utf8"),review=sha256(await readFile(fixture("workshop.binding-ir.json")));
const providerDigest=sha256(await readFile(fixture("provider.wat.in")));
const author=JSON.parse(await readFile(join(handoffs,"author.json"),"utf8")),profile="native-wit-object-task-v1";
assert.deepEqual([author.candidate,author.profile,author.historical.review],[product,profile,review]);
const runner="bin/workshop-run",stem="workshop-1.0.0-wit-wasi";
const wasm=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools";
const packages={},cases={},guests={},effects={},positions=["parameter","result","callback-parameter","callback-result"];
const root=await mkdtemp(join(tmpdir(),"wit-exchange-consumer-"));
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const hand=join(handoffs,route),stage=join(root,route),moved=join(root,"moved "+route),app=join(root,"client "+route);
		await mkdir(stage);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(hand,"package-set-receipt.json")});
		const [pkg]=receipt.packages,[archive]=pkg.artifacts;
		assert.deepEqual([pkg.name,pkg.profile,pkg.role,pkg.runtimeDelivery,pkg.requires,receipt.packages.length,pkg.artifacts.length,archive.path],
			["workshop",profile,"component","embedded",[],1,1,"archives/"+stem+".tar.gz"]);
		assert.deepEqual(author.rows[route],{tree: receipt.source.treeSha256,archive: archive.sha256,receipt: result.receiptSha256});
		const path=join(hand,archive.path),members=readClosedPackageTarGz(await readFile(path),{root: stem,maxInput: 72*1024**2,maxBytes: 256*1024**2});
		const meta=JSON.parse(members.get("lean-bridge-package.json")),irBytes=members.get("share/lean-bridge/binding-ir.json"),ir=JSON.parse(irBytes);
		assert.deepEqual([...members.keys()].sort(),[...Object.keys(meta.files),"lean-bridge-package.json"].sort());
		for(const [name,expected] of Object.entries(meta.files))
		{
			const member=members.get(name);assert.deepEqual({bytes: member.length,sha256: sha256(member)},expected,name);
		}
		assert.deepEqual([meta.command,meta.profile,meta.runtimeIdentity,meta.inputs,meta.bindingIrSha256,receipt.profiles[0].bindingIrSha256],
			[runner,profile,pkg.runtimeIdentity,["objects","callbacks","application"],hashBindingIr(ir),hashBindingIr(ir)]);
		const reviewed="share/lean-bridge/reviewed.binding-ir.json";
		assert.equal(members.has(reviewed),route==="reviewed");
		assert.equal(meta.reviewedSourceSha256,route==="reviewed"?review:undefined);
		if(route==="reviewed")assert.equal(sha256(members.get(reviewed)),review);
		assert.equal(sha256(irBytes),review);
		const decl=name=>ir.declarations.find(d=>d.name===name),id=decl("identity"),relay=decl("relay");
		const cb=ir.types.find(t=>t.id===relay.parameters[1].type.id);
		assert.equal(cb.kind,"callback");
		for(const slot of [id.parameters[0],id.result,relay.parameters[0],relay.result,cb.callable.parameters[0],cb.callable.result])
			assert.deepEqual(slot.type,{id: "host:meter.Box",kind: "named"});
		members.clear();
		await run("tar",["-xzf",path,"--no-same-owner","--no-same-permissions","-C",stage]);
		await rename(join(stage,stem),moved);
		const {stdout: dynamic}=await run("readelf",["-dW",join(moved,runner)]);
		const paths=[...dynamic.matchAll(/\((?:RUNPATH|RPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]);
		assert.deepEqual(paths,["$ORIGIN/../lib"]);
		packages[route]={
			receipt: result.receiptSha256,archive: archive.sha256,publicIr: review
			, reviewed: meta.reviewedSourceSha256??null,runner,runpath: paths[0]
			, verifiedMembers: Object.keys(meta.files).length
		};
		const {names,hashes,provider: providerSource}=await exchangeGuests(candidate,join(moved,"wit"),app,wasm);
		assert.equal(providerSource,providerDigest);
		const observed=[];
		for(const level of [0,2147483648,4294967293])
		{
			const code=template.replace(/@(OBJECTS|CALLS|API|TASKS)@/gu,(_,key)=>names[key]).replaceAll("@LEVEL@",String(level));
			const name="exchange-"+level;
			await writeFile(join(app,name+".wat"),code,{flag: "wx"});
			await run(wasm,["parse",name+".wat","-o",name+".wasm"],{cwd: app});
			await run(wasm,["component","targets",join(app,"public"),"--world","application",name+".wasm"],{cwd: app});
			hashes[name]=sha256(await readFile(join(app,name+".wasm")));
			for(const [provider,expected] of [["echo",101],["swap",202]])
			{
				const {stdout,stderr}=await run(join(moved,runner),["owner.wasm",provider+".wasm",name+".wasm"],
					{cwd: app,env: {PATH: "/no-author-tools",LANG: "C",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"},timeout: 60000});
				assert.equal(stderr,"");assert.equal(stdout,expected+"\n");
				observed.push({level,provider,result: Number(stdout)});
			}
		}
		cases[route]=observed;guests[route]=hashes;
		// One moved package serves every public caller; no separate rebuild for effects or delivery.
		if(mode)effects[route]=await workshopEffects({sdk: moved,runner: join(moved,runner),app,names},wasm);
	}
	assert.deepEqual(cases.ordinary,cases.reviewed);assert.deepEqual(guests.ordinary,guests.reviewed);
	if(mode)assert.deepEqual(effects.ordinary,effects.reviewed);
	assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
	await writeFile(report,canonicalJson({candidate: product,profile,positions,packages,client: sha256(template),provider: providerDigest,guests: guests.ordinary,cases,...mode?{effects}:{}}),{flag: "wx"});
	console.log("12 relocated executions recovered from typed callback refusal on the same registration and identified both equal-valued boxes.");
}
finally
{
	await rm(root,{recursive: true,force: true});
}
