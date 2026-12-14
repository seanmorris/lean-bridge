/** @file Transfer only exact prebuilt Counting wheels, original callers and stock ABI interpreters to an offline guest. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {pythonCountingAbis,pythonCountingRoutes} from "./lib/python-counting-original.mjs";
import {checkStockPythonCounting,openStockPythonCounting} from "./lib/stock-python-counting.mjs";
import {pythonJournalStockTools} from "./lib/stock-python-journal.mjs";
import {cpanConsumerModules,runOfflineLinuxConsumer} from "./lib/repaired-perl-tariff-container.mjs";
const [stage,route,destination,...extra]=process.argv.slice(2);assert.ok(pythonCountingRoutes.includes(route)&&destination&&!extra.length);const root=await realpath(stage),read=async p=>JSON.parse(await readFile(p)),opened={},archives=new Map(),selected={},libraries={},files={};for(const abi of pythonCountingAbis)
{
	const folder=join(root,abi,route),data=await read(join(folder,"data.json")),o=await openStockPythonCounting(join(folder,"handoff"),data,abi,route);opened[abi]=o;selected[abi]=data.receipt.packages.map(p=>{
		const [a]=p.artifacts,file=basename(a.path),item={name: p.name,version: p.version,file,sha256: a.sha256,requested: p.role==="component"};const prior=archives.get(file);if(prior)assert.deepEqual(prior.item,item);else archives.set(file,{item,path: join(folder,"handoff",a.path)});return item;
	}).sort((a,b)=>Number(b.requested)-Number(a.requested));libraries[abi]=Object.fromEntries(Object.entries(o.facts.libraries).map(([n,v])=>[n,v.sha256]));files[abi]={...o.files.component,...o.files.runtime};
}
assert.deepEqual(selected["311"][1],selected["312"][1]);assert.equal(archives.size,3);const dir=await mkdtemp(join(tmpdir(),"lb-stock-python-counting-"));try
{
	await mkdir(join(dir,"wheels"));for(const [name,a] of archives)await copyFile(a.path,join(dir,"wheels",name));const callers={},sources={};for(const name of ["client","fork","boundary","observe"])
	{
		const b=await readFile(["client","fork"].includes(name)?join(root,name+".py"):new URL("../tests/fixtures/candidate-python-counting/"+name+".py",import.meta.url));callers[name]=sha256(b);sources[["client","fork"].includes(name)?"tests/fixtures/python-sync-iterator/"+name+".py":"verifier:"+name+".py"]=sha256(b);await writeFile(join(dir,name+".py"),b,{flag: "wx"});
	}await writeFile(join(dir,"input.json"),canonicalJson({route,archives: [...archives.values()].map(v=>v.item).sort((a,b)=>a.file.localeCompare(b.file,"en")),selected,libraries,files,callers}),{flag: "wx"});const tools=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);assert.equal(tools.length,2);const commands=await Promise.all(tools.map(p=>realpath(p))),prefixes=[...new Set(commands.map(p=>{assert.equal(dirname(p).split("/").at(-1),"bin");const prefix=dirname(dirname(p));assert.ok(prefix.split("/").filter(Boolean).length>=3);return prefix;}))],repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-python-counting-host.mjs"),image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";for(const [i,p] of commands.entries())assert.deepEqual({python: sha256(await readFile(p)),pythonLibrary: sha256(await readFile(join(dirname(dirname(p)),"lib","libpython"+(i===0?"3.11":"3.12")+".so.1.0")))},pythonJournalStockTools[pythonCountingAbis[i]]);const transferred=[...cpanConsumerModules(repo,[worker]),...prefixes,join(dir,"wheels"),join(dir,"input.json"),...Object.keys(callers).map(n=>join(dir,n+".py"))],stock={image,...runOfflineLinuxConsumer(worker,[dir,...commands],transferred,image,768)};checkStockPythonCounting(stock,opened,sources,route);await writeFile(resolve(destination),canonicalJson(stock),{flag: "wx"});console.log("Executed stock Python Counting "+route+" on both ABIs, all three callers and physical placements.");
}finally
{await rm(dir,{recursive: true});}
