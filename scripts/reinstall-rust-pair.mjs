/** @file Transfer only exact Gauge/Inspector packages, the unchanged Rust caller and closed dependencies to an offline stock consumer. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runOfflineLinuxConsumer,cpanConsumerModules} from "./lib/repaired-perl-tariff-container.mjs";
import {openStockRustPair,checkStockRustPair} from "./lib/stock-rust-pair.mjs";
const [stage,route,registry,destination,...extra]=process.argv.slice(2);assert.ok(["ordinary","reviewed"].includes(route)&&destination&&!extra.length);const root=await realpath(stage),read=async p=>JSON.parse(await readFile(p)),data=await read(join(root,route,"data.json")),peer=await read(join(root,"peer/data.json")),primary=await openStockRustPair(join(root,route,"handoff"),data,route),other=await openStockRustPair(join(root,"peer/handoff"),peer,"peer"),components=[data,peer].map(d=>d.receipt.packages.find(p=>p.role==="component")),providers=[data,peer].map(d=>d.receipt.packages.find(p=>p.role==="runtime"));assert.deepEqual(providers[0],providers[1]);const packages=[...components,providers[0]].sort((a,b)=>a.name.localeCompare(b.name,"en")),dependenciesRaw=await readFile(join(registry,"dependencies.json")),dependencies=JSON.parse(dependenciesRaw);assert.equal(sha256(dependenciesRaw),"afe1c797be9c88992f01504abc61824dbbbfd37cfb1a3d367411df0d4b45279c");assert.equal(sha256(await readFile(join(registry,dependencies.archive))),dependencies.sha256);const source=await readFile(join(root,"consumer.rs"));assert.equal(sha256(source),"8e5ff5e294c8d3f311fd5ef45a51106bfb7d26fd8192c7ef5fa96b068e77d7e7");const dir=await mkdtemp(join(tmpdir(),"lb-stock-rust-pair-"));
try
{
	await mkdir(join(dir,"archives"));const inner={workshop: primary.facts.inner,inspector: other.facts.inner,"lean-bridge-task-runtime": primary.facts.runtime.inner};for(const p of packages)
	{
		const [a]=p.artifacts,from=join(root,p.name==="inspector"?"peer":route,"handoff",a.path);assert.equal(sha256(await readFile(from)),a.sha256);await copyFile(from,join(dir,"archives",a.sha256+".crate"));
	}await copyFile(join(registry,dependencies.archive),join(dir,dependencies.archive));await writeFile(join(dir,"consumer.rs"),source,{flag: "wx"});await writeFile(join(dir,"input.json"),canonicalJson({packages,dependencies,inner,caller: sha256(source)}),{flag: "wx"});
	const rustc=await realpath(process.env.LEAN_BRIDGE_RUSTC),cargo=await realpath(process.env.LEAN_BRIDGE_CARGO),prefixes=[...new Set([rustc,cargo].map(p=>{assert.equal(dirname(p).split("/").at(-1),"bin");const root=dirname(dirname(p));assert.ok(root.split("/").filter(Boolean).length>=3);return root;}))],repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-rust-pair-host.mjs"),image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",files=[...cpanConsumerModules(repo,[worker]),...prefixes,join(dir,"archives"),join(dir,dependencies.archive),join(dir,"consumer.rs"),join(dir,"input.json")],stock={image,...runOfflineLinuxConsumer(worker,[dir,rustc,cargo],files,image,1024)};assert.deepEqual([stock.rustc,stock.cargo],[sha256(await readFile(rustc)),sha256(await readFile(cargo))]);checkStockRustPair(stock,primary,other,route);await writeFile(resolve(destination),canonicalJson(stock),{flag: "wx"});console.log("Executed stock Rust Pair "+route+" with both load orders and both placements after foreign-owner rejection.");
}finally
{await rm(dir,{recursive: true});}
