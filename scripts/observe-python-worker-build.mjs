/** @file Observe the original worker project's actual CLI calls without replacing any builds or clients. */
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
const dest=process.env.LEAN_BRIDGE_PYTHON_WORKER_CAPTURES;assert.ok(dest);
const url=p=>pathToFileURL(resolve(p)).href,token="lean-bridge.vo1224.python-worker-cli";
globalThis[Symbol.for(token)]=async(req,ret)=>{
	const {command,args,cwd}=req;if(command!==process.execPath||args[1]!=="build")return;
	const project=args[3],output=args[7],route=basename(output).replace(/^handoff-/u,"");
	assert.deepEqual(args,[resolve("scripts/lean-bridge.mjs"),"build","--project",project,"--target","pypi","--output",output,"--format","json"]);
	assert.equal(cwd,project);assert.ok(["ordinary","reviewed","peer"].includes(route));assert.equal(basename(project),route==="peer"?"peer-author":"author");
	const v=JSON.parse(ret.stdout),raw=await readFile(join(output,"package-set-receipt.json")),receipt=JSON.parse(raw),b=v.result;
	assert.deepEqual([v.status,v.exitCode,v.project,v.cache,v.selection.targets],["ok",0,project,{policy: "off",directory: null},["pypi"]]);
	assert.deepEqual([b.project,b.output,b.targets,b.packages],[project,output,["pypi"],receipt.packages]);
	const packs=Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0].sha256]));
	const capture={
		route
		, tree: receipt.source.treeSha256
		, binding: b.bindingIrSha256
		, runtime: b.nativeRuntimeIdentity
		, packs
		, receipt: sha256(raw)
		, cache: v.cache
		, targets: b.targets
		, author: sha256(await realpath(project))
		, output: sha256(await realpath(output))};
	await writeFile(join(dest,route+".json"),canonicalJson(capture),{flag: "wx"});
};
const underlying=url("src/build/process-runner.mjs"),owner=url("tests/helpers/python-host-task-project.mjs");
const proxy="data:text/javascript,"+encodeURIComponent("import {processBuildRunner as real} from "+JSON.stringify(underlying)+"; export const processBuildRunner={...real, async capture(req){const ret=await real.capture(req);await globalThis[Symbol.for("+JSON.stringify(token)+")](req,ret);return ret;}};");
registerHooks({resolve: (specifier,ctx,next)=>ctx.parentURL===owner&&specifier==="../../src/build/process-runner.mjs"?{url: proxy,shortCircuit: true}:next(specifier,ctx)});
