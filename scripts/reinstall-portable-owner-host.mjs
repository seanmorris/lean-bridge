/** @file Transfer one authenticated owned-field handoff and only its downstream tools to an offline guest. */
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {copyFile,mkdir,mkdtemp,readFile,realpath,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {fieldHosts,fieldRoutes,fieldTargets} from "./lib/candidate-portable-owned-fields.mjs";
import {cpanConsumerModules,runOfflineLinuxConsumer} from "./lib/repaired-perl-tariff-container.mjs";
const [stage,host,route,destination,...extra]=process.argv.slice(2);assert.ok(fieldHosts.includes(host)&&fieldRoutes.includes(route)&&destination&&!extra.length);
const original=await realpath(stage),origin=JSON.parse(await readFile(join(original,"origin.json")));assert.equal(origin.route,route);
const dir=await mkdtemp(join(tmpdir(),"lb-owned-field-guest-"));
try
{
	const repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-portable-owner-host.mjs"),raw=await readFile(join(original,"handoff/package-set-receipt.json")),ext={python: "py",ruby: "rb",rust: "rs"}[host],caller=await readFile(join(original,"caller."+ext));
	const input={receipt: origin.receipt,caller: sha256(caller),dependencies: origin.dependencies};assert.equal(input.caller,origin.authority.callers[host].sha256);await mkdir(join(dir,"handoff/archives"),{recursive: true});await writeFile(join(dir,"handoff/package-set-receipt.json"),raw,{flag: "wx"});await writeFile(join(dir,"input.json"),canonicalJson(input),{flag: "wx"});await writeFile(join(dir,"caller."+ext),caller,{flag: "wx"});
	const selected=JSON.parse(raw).packages.find(p=>p.target===fieldTargets[host]);await copyFile(join(original,"handoff",selected.artifacts[0].path),join(dir,"handoff",selected.artifacts[0].path));
	if(host==="python")await copyFile(join(original,"typing_extensions-4.16.0-py3-none-any.whl"),join(dir,"typing_extensions-4.16.0-py3-none-any.whl"));
	if(host==="rust")
	{await mkdir(join(dir,"vendor"));await copyFile(join(original,"vendor",origin.dependencies.archive),join(dir,"vendor",origin.dependencies.archive));}
	assert.equal(sha256(raw),input.receipt);const pkg=JSON.parse(raw).packages.find(p=>p.target===fieldTargets[host]);assert.equal(pkg.artifacts.length,1);const archive=join(dir,"handoff",pkg.artifacts[0].path);assert.equal(sha256(await readFile(archive)),pkg.artifacts[0].sha256);
	const tools=host==="python"?JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS):host==="ruby"?[process.env.LEAN_BRIDGE_RUBY,process.env.LEAN_BRIDGE_GEM]:[process.env.LEAN_BRIDGE_RUSTC,process.env.LEAN_BRIDGE_CARGO];assert.equal(tools.length,2);
	const commands=await Promise.all(tools.map(p=>realpath(p))),prefixes=[...new Set(commands.map(p=>{assert.equal(dirname(p).split("/").at(-1),"bin");const root=dirname(dirname(p));assert.ok(root.split("/").filter(Boolean).length>=3);return root;}))];
	const modules=cpanConsumerModules(repo,[worker,"tests/helpers/python-wheel-install.mjs","tests/helpers/fin-container-edge-ruby-closure.mjs","tests/helpers/copied-fixture-install.mjs","src/build/native-artifacts.mjs"]);
	const files=[...modules,...prefixes,archive,join(dir,"handoff/package-set-receipt.json"),join(dir,"input.json"),join(dir,"caller."+ext)];
	if(host==="python")
	{const wheel=join(dir,"typing_extensions-4.16.0-py3-none-any.whl");assert.ok(existsSync(wheel));files.push(wheel);}
	if(host==="ruby")
	{const yaml="/usr/lib/x86_64-linux-gnu/libyaml-0.so.2";assert.equal(sha256(await readFile(yaml)),"8ec1a697056e210011fb1a78dcaad321e2c42ba83154343df56bba1be92371c7");files.push(yaml,await realpath(yaml));}
	if(host==="rust")files.push(join(dir,"vendor"));
	const image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",result=runOfflineLinuxConsumer(worker,[dir,host,route,...commands],files,image,host==="rust"?1024:512);
	assert.deepEqual([result.scope,result.host,result.route,result.receipt],["stock-installed-portable-claim-fields",host,route,input.receipt]);await writeFile(resolve(destination),canonicalJson({image,...result}),{flag: "wx"});console.log("Verified source-free Claim fields",host,route);
}finally
{await rm(dir,{recursive: true});}
