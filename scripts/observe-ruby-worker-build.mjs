/** @file Observe successful CLI builds in the original Ruby worker test without changing commands or failures. */
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
const key="lean-bridge.vo1224.ruby-worker-cli",dest=process.env.LEAN_BRIDGE_RUBY_WORKER_CAPTURES;assert.ok(dest);
globalThis[Symbol.for(key)]=async([cmd,args,options],stdout)=>{
	if(cmd!==process.execPath||args[1]!=="build")return;
	const project=args[3],output=args[7],route=basename(output),root=options.cwd;
	assert.deepEqual(args,[resolve("scripts/lean-bridge.mjs"),"build","--project",project,"--target","rubygems","--output",output,"--format","json"]);
	assert.ok(["ordinary","reviewed","peer"].includes(route));assert.equal(output,join(root,route));assert.equal(project,join(root,route==="peer"?"peer-author":"author"));
	const v=JSON.parse(stdout),b=v.result,raw=await readFile(join(output,"package-set-receipt.json")),r=JSON.parse(raw);
	assert.deepEqual([v.status,v.exitCode,v.project,v.cache,v.selection.targets],["ok",0,project,{policy: "off",directory: null},["rubygems"]]);
	assert.deepEqual([b.project,b.output,b.targets,b.packages],[project,output,["rubygems"],r.packages]);
	assert.deepEqual([b.bindingIrSha256,b.nativeRuntimeIdentity],[r.profiles[0].bindingIrSha256,r.profiles[0].runtimeIdentity]);
	const capture={
		route
		, cache: v.cache
		, targets: b.targets
		, tree: r.source.treeSha256
		, receipt: sha256(raw)
		, binding: b.bindingIrSha256
		, runtime: b.nativeRuntimeIdentity
		, gem: r.packages[0].artifacts[0].sha256
		, author: sha256(await realpath(project))
		, output: sha256(await realpath(output))};
	await writeFile(join(dest,route+".json"),canonicalJson(capture),{flag: "wx"});
};
// This fixture promisifies the original execFile. Await its native promisified form, including stdout/stderr.
const owner=pathToFileURL(resolve("tests/helpers/ruby-host-workers.mjs")).href;
const proxy="data:text/javascript,"+encodeURIComponent("import {promisify as native} from 'node:util'; import {execFile} from 'node:child_process'; export function promisify(fn){const run=native(fn); if(fn!==execFile)return run; return async(...args)=>{const result=await run(...args);await globalThis[Symbol.for("+JSON.stringify(key)+")](args,result.stdout);return result;};}");
registerHooks({resolve: (s,ctx,next)=>ctx.parentURL===owner&&s==="node:util"?{url: proxy,shortCircuit: true}:next(s,ctx)});
