/** @file Execute an original Claim field caller using only a stock language, exact release and closed dependencies. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {fieldHosts,fieldRoutes,fieldTargets,portableOwnedCaller} from "./lib/candidate-portable-owned-fields.mjs";
import {checkPortableResolver} from "./lib/successor-portable-checked-resolution.mjs";
import {runNativeConsumerBinary} from "./lib/native-consumer-binary.mjs";
const [dir,host,route,...tools]=process.argv.slice(2);assert.ok(fieldHosts.includes(host)&&fieldRoutes.includes(route));assert.equal(tools.length,2);
const full=route.endsWith("-full"),ext={python: "py",ruby: "rb",rust: "rs"}[host],input=JSON.parse(await readFile(join(dir,"input.json"))),root=join(dir,"handoff");
const raw=await readFile(join(root,"package-set-receipt.json"));assert.equal(sha256(raw),input.receipt);const receipt=JSON.parse(raw),pkg=receipt.packages.find(p=>p.target===fieldTargets[host]),[archive]=pkg.artifacts;
assert.equal(pkg.artifacts.length,1);assert.equal(sha256(await readFile(join(root,archive.path))),archive.sha256);
const source=await readFile(join(dir,"caller."+ext));assert.equal(portableOwnedCaller(()=>source,host,full).sha256,input.caller);
const load=p=>import(new URL("../"+p,import.meta.url)),version=exe=>execFileSync(exe,["--version"],{encoding: "utf8"}).trim(),env={},identities=[];
if(host==="python")
{
	assert.deepEqual(tools.map(version),["Python 3.11.18","Python 3.12.16"]);
	const wheel="typing_extensions-4.16.0-py3-none-any.whl",file=join(dir,wheel);assert.equal(sha256(await readFile(file)),"481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8");
	const base=await mkdtemp("/tmp/owned-field-wheelhouse-");await mkdir(join(base,"4.16.0"));await copyFile(file,join(base,"4.16.0",wheel));process.env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS=base;
}else if(host==="ruby")
{
	[env.LEAN_BRIDGE_RUBY,env.LEAN_BRIDGE_GEM]=tools;assert.match(version(tools[0]),/^ruby 3\.3\.12 /u);
}else
{
	[env.LEAN_BRIDGE_RUSTC,env.LEAN_BRIDGE_CARGO]=tools;assert.match(version(tools[0]),/^rustc 1\.90\.0 /u);assert.match(version(tools[1]),/^cargo 1\.90\.0 /u);
}
for(const path of tools)identities.push({version: version(path),sha256: sha256(await readFile(path))});
const checks=host==="rust"?(full?218:3):(full?219:5),success="owned-checked-record-"+(full?"":"result-only-")+host,expected=success+":"+checks+"\n",trials=[];
for(const python of host==="python"?tools:[null])
{
	const deps=host==="rust"?{record: input.dependencies,path: join(dir,"vendor",input.dependencies.archive)}:undefined;
	const trace=await runLanguageFinClient({profile: host,load,handoff: root,pkg,source,bounds: source,env,python,deps,requestName: pkg.name,runInstalled: runNativeConsumerBinary,policy: {success,checks,boundary: expected,module: "lean_owned_checked_records",resolvePython: true}});
	checkPortableResolver(pkg.name,{profile: host,trace,pkg,client: sha256(source),bounds: sha256(source),vendor: deps?.record,version: python?version(python).slice(7):undefined,requires: trace.requires});
	assert.deepEqual(trace.observations,[false,true].map(relocated=>({relocated,outputs: [expected,expected]})));trials.push(trace);
}
console.log(canonicalJson({scope: "stock-installed-portable-claim-fields",route,host,receipt: input.receipt,archive: archive.sha256,caller: sha256(source),identities,trials}));
