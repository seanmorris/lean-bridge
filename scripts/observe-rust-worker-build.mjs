/** @file Observe the real offline CLI installation and successful Cargo builds in the original Rust fixture. */
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
const dest=process.env.LEAN_BRIDGE_RUST_WORKER_CAPTURES;assert.ok(dest);
const tag="lean-bridge.vo1224.rust-worker-cli",helper=p=>pathToFileURL(resolve("tests/helpers",p)).href;
let installed;
globalThis[Symbol.for(tag)]=async(cmd,args,cwd,text)=>{
	if(cmd==="npm"&&args[0]==="install")
	{
		const tools=join(cwd,"tools"),archive=args.at(-1);
		assert.deepEqual(args,["install","--offline","--prefix",tools,"--ignore-scripts","--no-audit","--no-fund","--cache",join(cwd,"npm-cache"),archive]);
		assert.ok(archive.startsWith(join(cwd,"cli-candidate")+"/"));assert.equal(installed,undefined);
		const bin=join(tools,"node_modules/.bin/lean-bridge");
		installed={bin,cli: sha256(await readFile(archive)),entry: sha256(await readFile(bin))};return;
	}
	if(cmd!==process.execPath||args[1]!=="build")return;
	const project=args[3],output=args[7],route=basename(output);
	assert.deepEqual(args,[installed.bin,"build","--project",project,"--target","cargo","--output",output,"--json","--progress","none"]);
	assert.ok(["ordinary","reviewed","peer"].includes(route));assert.match(basename(project),/^producer-[A-Za-z0-9]+$/u);
	const v=JSON.parse(text),b=v.result,raw=await readFile(join(output,"package-set-receipt.json")),r=JSON.parse(raw);
	assert.deepEqual([v.status,v.exitCode,v.project,v.cache,v.selection.targets],["ok",0,project,{policy: "off",directory: null},["cargo"]]);
	assert.deepEqual([b.project,b.output,b.targets,b.packages],[project,output,["cargo"],r.packages]);
	assert.deepEqual([b.bindingIrSha256,b.nativeRuntimeIdentity],[r.profiles[0].bindingIrSha256,r.profiles[0].runtimeIdentity]);
	const capture={
		route
		, cli: installed.cli
		, entry: installed.entry
		, author: sha256(await realpath(project))
		, output: sha256(await realpath(output))
		, cache: v.cache
		, targets: b.targets
		, tree: r.source.treeSha256
		, receipt: sha256(raw)
		, binding: b.bindingIrSha256
		, packs: Object.fromEntries(r.packages.map(p=>[p.role,p.artifacts[0].sha256]))};
	await writeFile(join(dest,route+".json"),canonicalJson(capture),{flag: "wx"});
};
const original=helper("native-effect-consumers.mjs"),proxy="data:text/javascript,"+encodeURIComponent(
	"import {runNativeTool as run} from "+JSON.stringify(original)+"; export async function runNativeTool(...a){const out=await run(...a);await globalThis[Symbol.for("+JSON.stringify(tag)+")](a[0],a[1],a[2],out);return out;}");
registerHooks({resolve: (s,ctx,next)=>ctx.parentURL===helper("rust-host-publish.mjs")&&s==="./native-effect-consumers.mjs"?{url: proxy,shortCircuit: true}:next(s,ctx)});
