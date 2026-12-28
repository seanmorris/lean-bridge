#!/usr/bin/env node
/** @file Qualify an installed CLI against a loopback image and the same engine built by Nix. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createHash} from "node:crypto";
import {access,copyFile,cp,mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {promisify} from "node:util";
import {engineDefinitionSha256,readEngineImagePins} from "../src/build/engine-images.mjs";
import {engineOutputs,scenarios} from "./lib/engine-acceptance.mjs";
import {runConsumers} from "./lib/engine-consumers.mjs";

const execute=promisify(execFile);
const json=async path=>JSON.parse(await readFile(path,"utf8"));
const fixture={owned: "onboarding/owned-dotnet-callables",imports: "javascript-host-meter",tasks: "javascript-wasm-retained-tasks",streams: "javascript-wasm-generated-tasks"};
const prepare=async (cwd,scenario,targets)=>{
	if(Object.hasOwn(fixture,scenario))await cp(join("tests/fixtures",fixture[scenario]),cwd,{recursive: true});
	else
	{
		await mkdir(cwd);
		await writeFile(join(cwd,"lakefile.toml"),'name = "shop"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Shop"\n');
		await writeFile(join(cwd,"Shop.lean"),"namespace Shop\ndef quote (value : UInt32) : UInt32 := value * 2 + 6\nend Shop\n");
		await copyFile("lean-toolchain",join(cwd,"lean-toolchain"));
		const coordinates={
			npm: {name: "@example/shop",version: "2.0.0"}
			, cpan: {module: "LeanBridge::Shop",version: "1.000"}
			, "php-wasm": {npm: {name: "@example/shop-php-wasm",version: "2.0.0"},composer: {name: "example/shop-wasm",version: "2.0.0"}}
		};
		const config={schemaVersion: 1,modules: ["Shop"],exports: ["Shop.quote"],targets: Object.fromEntries(targets.filter(key=>coordinates[key]).map(key=>[key,coordinates[key]]))};
		if(!Object.keys(config.targets).length)delete config.targets;
		await writeFile(join(cwd,"lean-bridge.exports.json"),JSON.stringify(config)+"\n");
	}
	await copyFile("LICENSE",join(cwd,"LICENSE"));
	const git=async (...args)=>(await execute("git",args,{cwd})).stdout.trim();
	await git("init","-q");
	await git("add",".");
	await git("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-qm","Engine check");
	return git("rev-parse","HEAD");
};

const archives=async (receipt,targets)=>{
	const record=await json(receipt);
	if(record.kind==="lean-bridge-component-package-receipt")
		return [{target: "npm",name: "@example/shop",archives: [record.runtime,record.package].map(pkg=>({path: pkg.archive}))}];
	assert.deepEqual([...new Set(record.packages.map(pkg=>pkg.target))].sort(),[...targets].sort());
	return targets.map(target=>{
		const items=record.packages.filter(pkg=>pkg.target===target).sort((a,b)=>Number(b.role==="runtime")-Number(a.role==="runtime"));
		const files=items.flatMap(pkg=>pkg.artifacts);
		return {target,name: items.find(pkg=>pkg.role==="component")?.name,path: dirname(files[0].path),archives: files};
	});
};

const {ENGINE: engine,GITHUB_SHA: revision,GITHUB_RUN_ID: run,CLI_SHA256: cli,RUNNER_TEMP: temp}=process.env;
const entries=scenarios(engine);
const definition=await engineDefinitionSha256(".");
const identity={revision,run,cli,definition};
const work=await mkdtemp(join(temp??tmpdir(),"check-image-"));
const path=resolve("build/engine-images",engine+".json");
const image=engine==="mixed"?{}:await json(path);
const report={...image,engine,identity,rows: [],status: "failed"};
const pins=join(temp,"local-pins.json");
const bin=join(work,"node_modules/.bin/lean-bridge");
const audit=join(work,"audit");
const call=(args,backend)=>execute(bin,[...args,"--json","--progress","none"],{cwd: work
	, maxBuffer: 1<<25
	, env: {
		PATH: audit+":"+process.env.PATH
		, HOME: process.env.HOME
		, LANG: "C.UTF-8"
		, NIX_CONFIG: process.env.NIX_CONFIG
		, NIX_REMOTE: process.env.NIX_REMOTE
		, LEAN_BRIDGE_BUILD_BACKEND: backend,...(backend==="docker"&&engine!=="mixed"?{LEAN_BRIDGE_ENGINE_IMAGE_PINS: pins}:{})}
});
const inspect=async (root,transport)=>{
	const evidence=await json(join(root,"evidence/reproducibility.json"));
	assert.equal(evidence.result,"passed");
	assert.deepEqual(evidence.differences,[]);
	assert.deepEqual(evidence.builds.map(b=>b.name),["A","B"]);
	for(const {builder,artifacts} of evidence.builds)
	{
		assert.equal(builder.mode,"isolated");
		assert.equal(builder.transport,transport);
		if(builder.outputs)assert.deepEqual(builder.outputs,engineOutputs(engine));
		if(engine==="mixed")assert.deepEqual(builder.members.map(m=>m.transport),[transport,transport,transport]);
		assert.ok(artifacts>0);
	}
	return evidence;
};

const refusal=async (args,pattern)=>assert.rejects(call(args,"host"),e=>e.code>0&&pattern.test(e.stdout+"\n"+e.stderr));
const check=async (directory,scenario,targets)=>{
	const project=join(directory,"project");
	const source=await prepare(project,scenario,targets);
	const publish=output=>["publish","--dry-run","--project",project,...targets.flatMap(t=>["--target",t]),"--output",output];
	await refusal(publish(join(directory,"forbidden")),/host-build-not-publishable/u);
	await assert.rejects(access(join(directory,"forbidden/release")),{code: "ENOENT"});
	const builds=[],transports=[],elapsedMs=[];
	for(const transport of ["docker","nix"])
	{
		const gate=join(directory,transport);
		const started=performance.now();
		await call(publish(gate),transport);
		elapsedMs.push(Math.round(performance.now()-started));
		const evidence=await inspect(gate,transport);
		builds.push(evidence);
		transports.push(evidence.builds[0].builder.transport);
	}
	const [docker,nix]=builds;
	assert.deepEqual(docker.artifacts,nix.artifacts);
	assert.deepEqual(docker.source,nix.source);
	assert.equal(docker.candidate.inventorySha256,nix.candidate.inventorySha256);
	const installed=[];
	for(const transport of transports)
	{
		const root=join(directory,transport,"release",["copied","owned"].includes(scenario)?"packages/npm":".");
		const receipt=join(root,scenario==="copied"?"component-package-receipt.json":"package-set-receipt.json");
		const verify=["verify","--receipt",receipt];
		await call(verify,transport);
		const packages=await archives(receipt,targets);
		const consumer=join(directory,transport+"-consumer");
		const calls=await runConsumers({root,packages,targets,scenario,consumer});
		installed.push({transport,...calls});
		await rm(consumer,{recursive: true,force: true});
		// Damage only this transport's disposable release after its calls finish.
		await writeFile(join(root,packages[0].archives[0].path),"broken");
		await refusal(verify,/package-set-artifact-mismatch|archive differs from the receipt/u);
	}
	const {profiles,browsers}=installed[0];
	return {scenario,targets,source,profiles,browsers,installed,status: "passed",outputs: docker.builds[0].builder.outputs??engineOutputs(engine),inventory: docker.candidate.inventorySha256,transports,cleanBuilds: builds.flatMap(e=>e.builds).length,refusals: true,elapsedMs,buildMs: builds.flatMap(e=>e.builds.map(b=>b.durationMs))};
};

try
{
	const tar=resolve("build/cli/cli.tgz");
	assert.equal(createHash("sha256").update(await readFile(tar)).digest("hex"),cli);
	await writeFile(join(work,"package.json"),'{"private":true}\n');
	await execute("npm",["install","--offline","--no-audit","--ignore-scripts","--no-fund",tar],{cwd: work});
	await mkdir(audit);
	for(const tool of ["lean","leanc","lake","emcc","cc","clang","gcc"])
		await writeFile(join(audit,tool),"#!/bin/sh\necho 'unexpected host compiler' >&2\nexit 97\n",{mode: 0o755});
	if(engine!=="mixed")
	{
		const record=await readEngineImagePins(pins);
		assert.equal(record.repository,"127.0.0.1:5000/lean-bridge-engine");
		assert.deepEqual(record.images,[{engine,enginePath: image.enginePath,digest: image.digest,engineDefinitionSha256: definition}]);
		const reference=record.repository+"@"+image.digest;
		const docker=(await execute("which",["docker"])).stdout.trim();
		assert.match(docker,/^\/[\w./-]+$/u);
		// Intercept the CLI's actual Docker invocation. A local image inspection alone
		// cannot tell whether a build silently took the ordinary builder route.
		await writeFile(join(audit,"docker"),`#!/bin/sh
set -eu
case "$1" in
  build|buildx) exit 98 ;;
  run)
    case " $* " in *" --network none "*" ${reference} component ") ;; *) exit 99 ;; esac
    echo run >> "$(dirname "$0")/runs"
    ;;
esac
exec ${docker} "$@"
`,{mode: 0o755});
		for(const mode of ["coldPullMs","warmInspectMs"])
		{
			const start=performance.now();
			await execute(docker,mode==="coldPullMs"?["pull",reference]:["image","inspect",reference],{maxBuffer: 1<<25});
			report[mode]=Math.ceil(performance.now()-start);
		}
	}
	for(const [scenario,targets] of entries)
	{
		const directory=await mkdtemp(join(work,scenario+"-"));
		try
		{
			await writeFile(join(audit,"runs"),"");
			const row=await check(directory,scenario,targets);
			if(engine!=="mixed")
			{
				row.runs=(await readFile(join(audit,"runs"),"utf8")).split("\n").filter(line=>line==="run").length;
				assert.ok(row.runs>=2,"Expected a pinned Docker invocation for both clean builds");
			}
			report.rows.push(row);
			console.log(JSON.stringify(row));
		}
		catch(error)
		{
			console.error(scenario,error.message,error.stdout?.slice(-2500),error.stderr?.slice(-2500));
			report.rows.push({scenario,targets,status: "failed"});
		}
		finally
		{await rm(directory,{recursive: true,force: true});}
	}
	assert.ok(report.rows.every(row=>row.status==="passed"),"Engine qualification failed");
	report.status="passed";
}
finally
{
	await mkdir(dirname(path),{recursive: true});
	await writeFile(path,JSON.stringify(report,null,2)+"\n");
	await rm(work,{recursive: true,force: true});
}
