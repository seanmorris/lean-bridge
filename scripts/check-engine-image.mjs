#!/usr/bin/env node
/** @file Qualify an installed CLI against a loopback image and the same engine built by Nix. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createHash} from "node:crypto";
import {access,mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {promisify} from "node:util";
import {engineDefinitionSha256,readEngineImagePins} from "../src/build/engine-images.mjs";
import {engineOutputs,scenarios} from "./lib/engine-acceptance.mjs";
import {prepareEngineProject,runConsumers} from "./lib/engine-consumers.mjs";
import {createDiagnostic,describeFailure,failedCommandLog} from "./lib/engine-failure.mjs";

const execute=promisify(execFile);
const json=async path=>JSON.parse(await readFile(path,"utf8"));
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

// Read the gate before the per-scenario finally removes it. Only retain the
// failure and completed build names, never the invocation environment.
const diagnostic=createDiagnostic([[work,"<work>"],[process.env.HOME,"<home>"]]);
const failedGates=async directory=>{
	const failed=[];
	for(const transport of ["docker","nix"])
	{
		try
		{
			const gate=await json(join(directory,transport,"evidence/reproducibility.json"));
			if(gate.result!=="passed")
				failed.push({transport,completed: gate.builds.map(build=>build.name)
					, code: gate.failure?.code
					, message: diagnostic(gate.failure?.message)
					, hint: diagnostic(gate.failure?.hint)});
		}
		catch(error)
		{
			if(error.code!=="ENOENT")failed.push({transport,unreadable: true});
		}
	}
	return failed;
};

const refusal=async (args,pattern)=>assert.rejects(call(args,"host"),e=>e.code>0&&pattern.test(e.stdout+"\n"+e.stderr));
const check=async (directory,scenario,targets)=>{
	const project=join(directory,"project");
	const source=await prepareEngineProject(project,scenario,targets);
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
	// A native engine can fail before Node starts, for example while setting
	// up compiler inputs. Forward its exit status and keep stderr independently.
	const nix=(await execute("which",["nix"])).stdout.trim();
	assert.match(nix,/^\/[\w./-]+$/u);
	await writeFile(join(audit,"nix"),`#!/bin/bash
set -eu
case " $* " in
  *" run "*) exec 2> >(tee "$(dirname "$0")/nix.stderr" >&2) ;;
esac
exec ${nix} "$@"
`,{mode: 0o755});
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
		await writeFile(join(audit,"docker"),`#!/bin/bash
set -eu
case "$1" in
  build|buildx) exit 98 ;;
  run)
    case " $* " in *" --network none "*" ${reference} component ") ;; *) exit 99 ;; esac
    echo run >> "$(dirname "$0")/runs"
    exec 2> >(tee "$(dirname "$0")/engine.stderr" >&2)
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
			await writeFile(join(audit,"engine.stderr"),"");
			await writeFile(join(audit,"nix.stderr"),"");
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
			// The CLI puts diagnostics before progress events and may summarize process
			// failures. Preserve the engine's last diagnostic before removing the scratch tree.
			// An installed client's compiler reports through the build runner, which keeps
			// the exit status and output in the error's details, not on the error itself.
			const failure={...describeFailure(error,diagnostic)
				, engine: diagnostic(await readFile(join(audit,"engine.stderr"),"utf8"))
				, nix: diagnostic(await readFile(join(audit,"nix.stderr"),"utf8"))
				, gates: await failedGates(directory)};
			console.error(scenario,JSON.stringify(failure));
			const command=failedCommandLog(scenario,failure);
			if(command!==null)console.error(command);
			report.rows.push({scenario,targets,status: "failed",failure});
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
