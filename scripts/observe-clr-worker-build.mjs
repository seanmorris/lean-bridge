/** @file Record successful original NuGet publisher invocations; never replace the publisher or its output. */
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
const dest=process.env.LEAN_BRIDGE_CLR_CAPTURES;assert.ok(dest);
const token="lean-bridge.vo1224.clr-worker-build",helper=p=>pathToFileURL(resolve("tests/helpers",p)).href;
let installed;
globalThis[Symbol.for(token)]=async(cmd,args,cwd,text)=>{
	if(cmd==="npm"&&args[0]==="install")
	{
		const tools=join(cwd,"tools"),archive=args.at(-1),bin=join(tools,"node_modules/.bin/lean-bridge");
		assert.deepEqual(args,["install","--offline","--prefix",tools,"--ignore-scripts","--no-audit","--no-fund","--cache",join(cwd,"cache"),archive]);
		assert.ok(archive.startsWith(join(cwd,"cli")+"/"));assert.equal(installed,undefined);
		installed={bin,cli: sha256(await readFile(archive)),entry: sha256(await readFile(bin))};return;
	}
	if(cmd!==process.execPath||args[1]!=="build")return;
	const project=args[3],output=args[7],route=basename(output);
	assert.deepEqual(args,[installed.bin,"build","--project",project,"--target","nuget","--output",output,"--json","--progress","none"]);
	assert.ok(["ordinary","peer","reviewed"].includes(route));assert.equal(basename(project),"author-"+route);
	const v=JSON.parse(text),b=v.result,raw=await readFile(join(output,"package-set-receipt.json")),r=JSON.parse(raw);
	assert.deepEqual([v.status,v.exitCode,v.project,v.cache,v.selection.targets],["ok",0,project,{policy: "off",directory: null},["nuget"]]);
	assert.deepEqual([b.project,b.output,b.targets,b.packages],[project,output,["nuget"],r.packages]);
	const [p]=r.profiles;assert.deepEqual([b.bindingIrSha256,b.nativeRuntimeIdentity],[p.bindingIrSha256,p.runtimeIdentity]);
	const record={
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
		, runtime: b.nativeRuntimeIdentity
		, publicIr: sha256(await readFile(join(output,"binding-ir.json")))
		, elaboration: sha256(await readFile(join(output,"host-export-evidence.json")))
		, archive: r.packages[0].artifacts[0]};
	await writeFile(join(dest,route+".json"),canonicalJson(record),{flag: "wx"});
};
const original=helper("native-effect-consumers.mjs"),proxy="data:text/javascript,"+encodeURIComponent(
	"import {runNativeTool as run} from "+JSON.stringify(original)+"; export async function runNativeTool(...a){const out=await run(...a);await globalThis[Symbol.for("+JSON.stringify(token)+")](a[0],a[1],a[2],out);return out;}");
registerHooks({resolve: (s,c,next)=>c.parentURL===helper("dotnet-worker-packages.mjs")&&s==="./native-effect-consumers.mjs"?{url: proxy,shortCircuit: true}:next(s,c)});
