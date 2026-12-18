/** @file Independently resolve a staged exact Dials gem by name and run both original programs offline. */
import assert from "node:assert/strict";
import {copyFile,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runOfflineLinuxConsumer,cpanConsumerModules} from "./lib/repaired-perl-tariff-container.mjs";
import {checkStockRubyDials} from "./lib/stock-ruby-dials.mjs";
const [stage,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const original=await realpath(stage),r=JSON.parse(await readFile(join(original,"origin.json"))),f=r.opened.facts;
const dir=await mkdtemp(join(tmpdir(),"lb-stock-ruby-dials-"));
try
{
	const [a]=f.package.artifacts;assert.equal(sha256(await readFile(join(original,"handoff",a.path))),a.sha256);await copyFile(join(original,"handoff",a.path),join(dir,"component.gem"));const callers={};
	for(const [name,key] of [["consumer.rb","tests/fixtures/native-immediate-cursor/consumer.rb"],["observations.rb","verifier:observations.rb"]])
	{const source=await readFile(join(original,name));assert.equal(sha256(source),r.sources[key]);callers[name]=sha256(source);await copyFile(join(original,name),join(dir,name));}
	await writeFile(join(dir,"input.json"),canonicalJson({archive: a.sha256,files: r.opened.files,libraries: f.libraries,callers}),{flag: "wx"});
	const ruby=await realpath(process.env.LEAN_BRIDGE_RUBY),gem=await realpath(process.env.LEAN_BRIDGE_GEM),prefixes=[...new Set([ruby,gem].map(p=>{assert.equal(dirname(p).split("/").at(-1),"bin");const root=dirname(dirname(p));assert.ok(root.split("/").filter(Boolean).length>=3);return root;}))],repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-ruby-dials-host.mjs");
	const yaml="/usr/lib/x86_64-linux-gnu/libyaml-0.so.2";assert.equal(sha256(await readFile(yaml)),"8ec1a697056e210011fb1a78dcaad321e2c42ba83154343df56bba1be92371c7");
	const files=[...cpanConsumerModules(repo,[worker]),...prefixes,join(dir,"component.gem"),join(dir,"consumer.rb"),join(dir,"observations.rb"),join(dir,"input.json"),yaml,await realpath(yaml)],image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
	const stock={image,...runOfflineLinuxConsumer(worker,[dir,ruby,gem],files,image,512)};checkStockRubyDials(stock,r.opened,r.sources);assert.deepEqual([stock.ruby,stock.gem],[sha256(await readFile(ruby)),sha256(await readFile(gem))]);
	await writeFile(resolve(destination),canonicalJson(stock),{flag: "wx"});console.log("Verified stock Ruby Dials original, boundary and shutdown callers before and after relocation: "+r.route);
}finally
{await rm(dir,{recursive: true});}
