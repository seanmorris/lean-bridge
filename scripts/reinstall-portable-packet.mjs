/** Supply one verified stock host, its exact release archive and its original packet caller to a clean guest. */
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {realpath,readFile,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {archiveDigest} from "./lib/candidate-oracle-handoff.mjs";
import {cpanConsumerModules,runOfflineLinuxConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {portablePacketHosts} from "./lib/candidate-portable-packet-inputs.mjs";
const [stage,profile,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length&&Object.hasOwn(portablePacketHosts,profile));
const dir=await realpath(stage),repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/reinstall-portable-packet-host.mjs");
const {suite,route,product,release}=JSON.parse(await readFile(join(dir,"origin.json")));assert.ok(["aliases","variants"].includes(suite));
const {ext,target}=portablePacketHosts[profile],root=join(dir,"handoff"),receipt=join(root,"package-set-receipt.json"),bytes=await readFile(receipt);assert.equal(sha256(bytes),release.receipt);
const [a]=JSON.parse(bytes).packages.find(p=>p.target===target).artifacts;assert.deepEqual(a,release.archives[target]);assert.ok(a.path.startsWith("archives/")&&!a.path.includes(".."));
const archive=join(root,a.path);assert.equal(await archiveDigest(archive),a.sha256);
const tools=profile==="python"?JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS):profile==="ruby"?[process.env.LEAN_BRIDGE_RUBY,process.env.LEAN_BRIDGE_GEM]:[process.env.LEAN_BRIDGE_RUSTC,process.env.LEAN_BRIDGE_CARGO];
assert.equal(tools.length,2);const commands=await Promise.all(tools.map(p=>realpath(p)));const prefixes=commands.map(p=>{
	assert.ok(p.includes("/bin/")&&dirname(p).endsWith("/bin"));const prefix=dirname(dirname(p));
	assert.ok(prefix.split("/").filter(Boolean).length>=2&&!["/usr/local","/usr/share","/usr/lib","/app/build"].includes(prefix),"Supply dedicated downstream toolchain prefixes");return prefix;
});
const modules=cpanConsumerModules(repo,[worker,...["tests/helpers/python-wheel-install.mjs","tests/helpers/fin-container-edge-ruby-closure.mjs","tests/helpers/copied-fixture-install.mjs","src/build/native-artifacts.mjs"].map(p=>join(repo,p))]);
const files=[...modules,...prefixes,receipt,archive,join(repo,"tests/fixtures/candidate-portable-packets/"+suite+"."+ext)];
if(profile==="ruby"){
	// This Debian-built RubyGems uses libyaml to verify the gem's own checksum manifest.
	// Supply Ruby's OS dependency, never a replacement for a library shipped in the gem.
	const yaml="/usr/lib/x86_64-linux-gnu/libyaml-0.so.2";assert.equal(await archiveDigest(yaml),"8ec1a697056e210011fb1a78dcaad321e2c42ba83154343df56bba1be92371c7");
	files.push(yaml,await realpath(yaml));
}
if(profile==="rust")files.push(join(dir,"vendor"),join(repo,"tests/fixtures/candidate-portable-packets/"+suite+"-invalid.rs"));
const wheel=join(dir,"typing_extensions-4.16.0-py3-none-any.whl");if(profile==="python"&&existsSync(wheel))files.push(wheel);
const image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
const result=runOfflineLinuxConsumer(worker,[dir,suite,profile,release.receipt,...commands],files,image,profile==="rust"?1024:512);
assert.deepEqual([result.profile,result.receipt,result.suite],[profile,release.receipt,suite]);
await writeFile(resolve(destination),canonicalJson({product,route,image,...result}),{flag:"wx"});console.log("Installed and relocated",suite,route,profile,product.slice(0,8));
