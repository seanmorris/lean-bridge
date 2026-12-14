/** @file Transfer exact Journal crates, original programs and a verified Cargo closure to a clean offline consumer. */
import assert from "node:assert/strict";
import {copyFile,cp,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runOfflineLinuxConsumer,cpanConsumerModules} from "./lib/repaired-perl-tariff-container.mjs";
import {checkStockRustJournal} from "./lib/stock-rust-journal.mjs";
const [stage,registry,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const original=await realpath(stage),r=JSON.parse(await readFile(join(original,"origin.json"))),raw=await readFile(join(original,"handoff/package-set-receipt.json")),dependenciesRaw=await readFile(join(registry,"dependencies.json")),dependencies=JSON.parse(dependenciesRaw);assert.equal(sha256(dependenciesRaw),"afe1c797be9c88992f01504abc61824dbbbfd37cfb1a3d367411df0d4b45279c");assert.equal(sha256(await readFile(join(registry,dependencies.archive))),dependencies.sha256);
const dir=await mkdtemp(join(tmpdir(),"lb-stock-rust-journal-"));
try
{
	await cp(join(original,"handoff"),join(dir,"handoff"),{recursive: true,errorOnExist: true,force: false});await mkdir(join(dir,"registry"));await copyFile(join(registry,dependencies.archive),join(dir,"registry",dependencies.archive));const callers={};
	for(const [id,name,key] of [["original","consumer.rs","tests/fixtures/native-sync-io-clients/consumer.rs"],["boundary","observations.rs","verifier:observations.rs"]])
	{const source=await readFile(join(original,name));assert.equal(sha256(source),r.sources[key]);callers[id]=sha256(source);await writeFile(join(dir,id+".rs"),source,{flag: "wx"});}
	await writeFile(join(dir,"input.json"),canonicalJson({receipt: sha256(raw),dependencies,inner: r.opened.facts.crates.hashes,callers}),{flag: "wx"});
	const rustc=await realpath(process.env.LEAN_BRIDGE_RUSTC),cargo=await realpath(process.env.LEAN_BRIDGE_CARGO),prefixes=[...new Set([rustc,cargo].map(p=>{assert.equal(dirname(p).split("/").at(-1),"bin");const root=dirname(dirname(p));assert.ok(root.split("/").filter(Boolean).length>=3);return root;}))],repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-rust-journal-host.mjs"),image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
	const files=[...cpanConsumerModules(repo,[worker]),...prefixes,join(dir,"handoff"),join(dir,"registry"),join(dir,"input.json"),join(dir,"original.rs"),join(dir,"boundary.rs")],stock={image,...runOfflineLinuxConsumer(worker,[dir,rustc,cargo],files,image,1024)};assert.deepEqual([stock.rustc,stock.cargo],[sha256(await readFile(rustc)),sha256(await readFile(cargo))]);checkStockRustJournal(stock,r.opened,r.sources,r.data.receipt);await writeFile(resolve(destination),canonicalJson(stock),{flag: "wx"});console.log("Executed stock Rust Journal original, boundary and cleanup callers in both placements: "+r.route);
}finally
{await rm(dir,{recursive: true});}
