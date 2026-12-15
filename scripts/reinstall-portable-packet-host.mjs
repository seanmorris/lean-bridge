/** @file Downstream application in an offline container. No source checkout or Lean toolchain is supplied. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {checkPortableResolver} from "./lib/successor-portable-checked-resolution.mjs";
import {stockPortableCaller,stockPortableProgram} from "./lib/stock-portable-caller.mjs";
import {pythonTypingWheels} from "../tests/helpers/python-wheel-install.mjs";
const [dir,suite,profile,pin,...tools]=process.argv.slice(2),caller=stockPortableCaller(suite,profile);
const root=join(dir,"handoff"),raw=await readFile(join(root,"package-set-receipt.json"));assert.equal(sha256(raw),pin);
const pkg=JSON.parse(raw).packages.find(p=>p.target===caller.target),[file]=pkg.artifacts;
assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.artifacts.length],[caller.name,"1.0.0","component",1]);assert.equal(sha256(await readFile(join(root,file.path))),file.sha256);
const python=profile==="python",{source,bounds,policy}=await stockPortableProgram(suite,profile,p=>readFile(new URL("../"+p,import.meta.url)));
const load=p=>{
	assert.ok(["tests/helpers/python-wheel-install.mjs","tests/helpers/copied-fixture-install.mjs","tests/helpers/fin-container-edge-ruby-closure.mjs","src/build/native-artifacts.mjs"].includes(p),p);
	return import(new URL("../"+p,import.meta.url));
};
const version=exe=>execFileSync(exe,["--version"],{encoding: "utf8"}).trim(),env={},identities=[];
let deps;if(python)
{
	assert.deepEqual(tools.map(version),["Python 3.11.18","Python 3.12.16"]);env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS=await mkdtemp("/tmp/packet-wheelhouse-");
	const name="typing_extensions-4.16.0-py3-none-any.whl",path=join(dir,name);
	const wheel=await readFile(path).catch(e=>{if(e.code!=="ENOENT")throw e;return null;});
	if(wheel)
	{assert.equal(sha256(wheel),pythonTypingWheels["4.16.0"]);const v=join(env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS,"4.16.0");await mkdir(v);await cp(path,join(v,name));}
	// The wheel installer reads its closed dependency feed from the guest process environment.
	process.env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS=env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS;
}else if(profile==="ruby")
{
	assert.equal(tools.length,2);[env.LEAN_BRIDGE_RUBY,env.LEAN_BRIDGE_GEM]=tools;assert.match(version(tools[0]),/^ruby 3\.3\.12 /u);
}else
{
	assert.equal(tools.length,2);[env.LEAN_BRIDGE_RUSTC,env.LEAN_BRIDGE_CARGO]=tools;assert.match(version(tools[0]),/^rustc 1\.90\.0 /u);assert.match(version(tools[1]),/^cargo 1\.90\.0 /u);
	const record=JSON.parse(await readFile(join(dir,"vendor/dependencies.json")));assert.equal(record.archive,"rust-dependencies.tar.gz");deps={record,path: join(dir,"vendor",record.archive)};
}
for(const path of tools)identities.push({file: path.slice(dirname(dirname(path)).length+1),version: version(path),sha256: sha256(await readFile(path))});
const trials=[];for(const exe of python?tools:[null])
{
	const trace=await runLanguageFinClient({profile,load,handoff: root,pkg,source,bounds,env,python: exe,deps,policy,requestName: pkg.name});
	checkPortableResolver(pkg.name,{profile,trace,pkg,client: sha256(source),bounds: sha256(bounds),version: exe?version(exe).split(" ")[1]:undefined,vendor: deps?.record,requires: trace.requires});
	assert.deepEqual(trace.observations,[false,true].map(relocated=>({relocated,outputs: [policy.success+":"+policy.checks+"\n",policy.boundary]})));trials.push(trace);
}
console.log(canonicalJson({receipt: pin,profile,suite,identities,trials}));
