/** @file Produce exact native Rust direct-IO releases; independent installs are a separate gate. */
import assert from "node:assert/strict";
import {cp,mkdir,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {rustJournalRoutes as journalRoutes} from "./lib/rust-journal-original.mjs";
import {repairedRustJournalInputs,rustJournalBuildOptions,captureRustJournalBuild} from "./lib/repaired-rust-journal.mjs";
import {openStockRustJournal} from "./lib/stock-rust-journal.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const inputs=await repairedRustJournalInputs(cwd),hash=v=>sha256(canonicalJson(v)),read=async p=>JSON.parse(await readFile(p)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
if(dest==="--preflight")
{
	for(const route of journalRoutes)
	{const p=await inputs.prepare(route);await rm(p.directory,{recursive: true});}
	console.log("Verified native Rust Journal sources, independent review, both author trees and both Lake snapshots.");process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await inputs.load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await inputs.load("src/release/package-set-receipt.mjs"),out=resolve(dest),roots=new Set(),groups={};await mkdir(out);
const registry=await realpath(process.env.LEAN_BRIDGE_RUST_SYNC_REGISTRY),dependencies=await read(join(registry,"dependencies.json"));assert.equal(dependencies.sha256,"f4f1f4f5e12f2fff28d5c79387be4fd9faf652db157e0c31ff853fa1589d6f8c");assert.equal(sha256(await readFile(join(registry,dependencies.archive))),dependencies.sha256);assert.equal(dependencies.lockSha256,"462dbe36b9617bef5c9d95b5586f0efa394999fa7e6e346f8ed67e272590757b");
assert.equal(hash(dependencies),"afe1c797be9c88992f01504abc61824dbbbfd37cfb1a3d367411df0d4b45279c");
for(const route of journalRoutes)
{
	const dir=join(out,route);await mkdir(dir);await cp(registry,join(dir,"registry"),{recursive: true,errorOnExist: true,force: false});const trials=[],stable=[];
	for(const pass of ["first","second"])
	{
		console.log(route+"/"+pass+": clean native Rust Journal compiler build");const p=await inputs.prepare(route),output=join(p.directory,"release"),records=join(dir,pass);await mkdir(records);
		try
		{
			const options=rustJournalBuildOptions(p,route,output),built=await buildCanonicalProject(options);
			const data={configuration: p.configuration,configurationSource: p.configurationSource,manifest: await read(join(output,"native-release.json")),receipt: (await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")})).receipt,ir: await read(join(output,"binding-ir.json")),elaboration: await read(join(output,"host-export-evidence.json"))};
			const capture=await captureRustJournalBuild(options,built,data,route,pass,roots);await openStockRustJournal(output,data);
			await save(join(records,"data.json"),data);await save(join(records,"capture.json"),capture);
			if(pass==="first")await retainPackageSetEvidence(output,join(dir,"handoff"));else assert.deepEqual(data,stable[0]);stable.push(data);
			trials.push({capture: hash(capture),semantic: hash(data)});console.log(route+"/"+pass+" verified "+hash(data));
		}finally
		{await rm(p.directory,{recursive: true});}
	}
	const group={product,verifier,route,sources: inputs.sources,registry: hash(dependencies),trials};await save(join(dir,"group.json"),group);groups[route]=hash(group);
}
assert.equal(roots.size,8);console.log("Verified native Rust Journal compiler builds: "+hash(groups));
