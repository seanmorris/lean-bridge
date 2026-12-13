/** Downstream application in an offline container. No source checkout or Lean toolchain is supplied. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {checkPortableResolver} from "./lib/successor-portable-checked-resolution.mjs";
import {portablePacketHosts,portablePacketPins,rejectRustPacket} from "./lib/candidate-portable-packet-inputs.mjs";
import {pythonTypingWheels} from "../tests/helpers/python-wheel-install.mjs";
const [dir,suite,profile,pin,...tools]=process.argv.slice(2);assert.ok(["aliases","variants"].includes(suite)&&Object.hasOwn(portablePacketHosts,profile));
const root=join(dir,"handoff"),raw=await readFile(join(root,"package-set-receipt.json"));assert.equal(sha256(raw),pin);
const {ext,target}=portablePacketHosts[profile],pkg=JSON.parse(raw).packages.find(p=>p.target===target),[file]=pkg.artifacts;
assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.artifacts.length],[suite+"-api","1.0.0","component",1]);assert.equal(sha256(await readFile(join(root,file.path))),file.sha256);
const blob=ext=>readFile(new URL("../tests/fixtures/candidate-portable-packets/"+suite+ext,import.meta.url));
const program=(await blob("."+ext)).toString();assert.equal(program.split("__EDGE__").length,2);
const python=profile==="python",source=Buffer.from(program.replace("__EDGE__",python?"False":"false")),bounds=Buffer.from(program.replace("__EDGE__",python?"True":"true"));
const invalid=profile==="rust"?await blob("-invalid.rs"):null,output=portablePacketPins[suite].output;
const load=p=>{
	assert.ok(["tests/helpers/python-wheel-install.mjs","tests/helpers/copied-fixture-install.mjs","tests/helpers/fin-container-edge-ruby-closure.mjs","src/build/native-artifacts.mjs"].includes(p),p);
	return import(new URL("../"+p,import.meta.url));
};
const version=exe=>execFileSync(exe,["--version"],{encoding:"utf8"}).trim(),env={},identities=[];
let deps;if(python){
	assert.deepEqual(tools.map(version),["Python 3.11.18","Python 3.12.16"]);env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS=await mkdtemp("/tmp/packet-wheelhouse-");
	const name="typing_extensions-4.16.0-py3-none-any.whl",path=join(dir,name);
	const wheel=await readFile(path).catch(e=>{if(e.code!=="ENOENT")throw e;return null;});
	if(wheel){assert.equal(sha256(wheel),pythonTypingWheels["4.16.0"]);const v=join(env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS,"4.16.0");await mkdir(v);await cp(path,join(v,name));}
}else if(profile==="ruby"){
	assert.equal(tools.length,2);[env.LEAN_BRIDGE_RUBY,env.LEAN_BRIDGE_GEM]=tools;assert.match(version(tools[0]),/^ruby 3\.3\.12 /u);
}else{
	assert.equal(tools.length,2);[env.LEAN_BRIDGE_RUSTC,env.LEAN_BRIDGE_CARGO]=tools;assert.match(version(tools[0]),/^rustc 1\.90\.0 /u);assert.match(version(tools[1]),/^cargo 1\.90\.0 /u);
	const record=JSON.parse(await readFile(join(dir,"vendor/dependencies.json")));assert.equal(record.archive,"rust-dependencies.tar.gz");deps={record,path:join(dir,"vendor",record.archive)};
}
const policy={module:"lean_"+suite,success:suite+"-packet",checks:2,boundary:output,resolvePython:true,
	checkInstalledRust:(app,e,c,resolver)=>rejectRustPacket(app,e,c,suite,invalid,resolver)};
for(const path of tools)identities.push({file:path.slice(dirname(dirname(path)).length+1),version:version(path),sha256:sha256(await readFile(path))});
const trials=[];for(const exe of python?tools:[null]){
	const trace=await runLanguageFinClient({profile,load,handoff:root,pkg,source,bounds,env,python:exe,deps,policy,requestName:pkg.name});
	checkPortableResolver(pkg.name,{profile,trace,pkg,client:sha256(source),bounds:sha256(bounds),version:exe?version(exe).split(" ")[1]:undefined,vendor:deps?.record,requires:trace.requires});
	assert.deepEqual(trace.observations,[false,true].map(relocated=>({relocated,outputs:[suite+"-packet:2\n",output]})));trials.push(trace);
}
console.log(canonicalJson({receipt:pin,profile,suite,identities,trials}));
