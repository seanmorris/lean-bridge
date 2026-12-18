/** @file Record successful calls to the installed CLI without changing the original test, tool arguments or results. */
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";

const dest=process.env.LEAN_BRIDGE_JVM_BUILD_OBSERVATIONS;assert.ok(dest);
const path=p=>pathToFileURL(resolve("tests/helpers",p)).href,token="lean-bridge.vo1224.jvm-worker-cli";
globalThis[Symbol.for(token)]=async(cmd,args,text)=>{
	if(cmd!==process.execPath||args[1]!=="build")return;
	const [, , ,project, ,target, ,output]=args,route=basename(output);
	assert.deepEqual(args.slice(1),["build","--project",project,"--target","maven","--output",output,"--json","--progress","none"]);
	assert.ok(args[0].endsWith("/node_modules/.bin/lean-bridge"));assert.ok(["ordinary","reviewed","peer"].includes(route));assert.equal(basename(project),"author-"+route);
	const v=JSON.parse(text),raw=await readFile(join(output,"package-set-receipt.json"));
	assert.deepEqual([v.status,v.exitCode,v.project,v.cache,v.selection.targets],["ok",0,project,{policy: "off",directory: null},[target]]);
	const b={route,tree: JSON.parse(raw).source.treeSha256,receipt: sha256(raw),cache: v.cache,targets: v.selection.targets,author: sha256(await realpath(project)),output: sha256(await realpath(output))};
	await writeFile(join(dest,route+".json"),canonicalJson(b),{flag: "wx"});
};
const original=path("native-effect-consumers.mjs"),proxy="data:text/javascript,"+encodeURIComponent(
	"import {runNativeTool as run} from "+JSON.stringify(original)+"; export async function runNativeTool(...args){const text=await run(...args);await globalThis[Symbol.for("+JSON.stringify(token)+")](args[0],args[1],text);return text;}"
);
const resolveImport=(spec,context,next)=>{
	if(context.parentURL===path("jvm-worker-packages.mjs")&&spec==="./native-effect-consumers.mjs")return {url: proxy,shortCircuit: true};
	return next(spec,context);
};
registerHooks({resolve: resolveImport});
