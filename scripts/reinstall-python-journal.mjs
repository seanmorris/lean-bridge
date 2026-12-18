/** @file Send exact ABI-specific Journal wheels, original calls and dedicated stock interpreters to a source-free offline consumer. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {pythonJournalAbis,pythonJournalRoutes} from "./lib/python-journal-original.mjs";
import {checkStockPythonJournal,openStockPythonJournal,pythonJournalStockTools} from "./lib/stock-python-journal.mjs";
import {cpanConsumerModules,runOfflineLinuxConsumer} from "./lib/repaired-perl-tariff-container.mjs";
const [stage,route,destination,...extra]=process.argv.slice(2);assert.ok(pythonJournalRoutes.includes(route)&&destination&&!extra.length);const root=await realpath(stage),read=async p=>JSON.parse(await readFile(p)),inputs={},archives=new Map(),selected={},libraries={},files={};for(const abi of pythonJournalAbis)
{
	const folder=join(root,abi,route),data=await read(join(folder,"data.json")),opened=await openStockPythonJournal(join(folder,"handoff"),data,abi,route);inputs[abi]={data,opened};selected[abi]=data.receipt.packages.map(p=>{
		const [a]=p.artifacts,file=basename(a.path),item={name: p.name,version: p.version,file,sha256: a.sha256,requested: p.role==="component"};const prior=archives.get(file);if(prior)assert.deepEqual(prior.item,item);else archives.set(file,{item,path: join(folder,"handoff",a.path)});return item;
	}).sort((a,b)=>Number(b.requested)-Number(a.requested));libraries[abi]=Object.fromEntries(Object.entries(opened.facts.libraries).map(([n,v])=>[n,v.sha256]));files[abi]={...opened.files.component,...opened.files.runtime};
}
assert.deepEqual(selected["311"][1],selected["312"][1]);assert.equal(archives.size,3);const dir=await mkdtemp(join(tmpdir(),"lb-stock-python-journal-"));try
{
	await mkdir(join(dir,"wheels"));for(const [name,a] of archives)await copyFile(a.path,join(dir,"wheels",name));const source=await readFile(join(root,"consumer.py"));assert.equal(sha256(source),"24e2400c59d7f1f9f0b1f22f74a087a75369796f6aab57c8f7f005a4b81a9d0b");const callers={original: sha256(source)};await writeFile(join(dir,"original.py"),source,{flag: "wx"});for(const name of ["boundary","observe"])
	{const b=await readFile(new URL("../tests/fixtures/candidate-python-journal/"+name+".py",import.meta.url));callers[name]=sha256(b);await writeFile(join(dir,name+".py"),b,{flag: "wx"});}
	await writeFile(join(dir,"input.json"),canonicalJson({route,archives: [...archives.values()].map(v=>v.item).sort((a,b)=>a.file.localeCompare(b.file,"en")),selected,libraries,files,callers}),{flag: "wx"});const tools=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);assert.equal(tools.length,2);const commands=await Promise.all(tools.map(p=>realpath(p))),prefixes=[...new Set(commands.map(p=>{assert.equal(dirname(p).split("/").at(-1),"bin");const prefix=dirname(dirname(p));assert.ok(prefix.split("/").filter(Boolean).length>=3);return prefix;}))],repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-python-journal-host.mjs"),image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";for(const [i,p] of commands.entries())assert.deepEqual({python: sha256(await readFile(p)),pythonLibrary: sha256(await readFile(join(dirname(dirname(p)),"lib","libpython"+(i===0?"3.11":"3.12")+".so.1.0")))},pythonJournalStockTools[pythonJournalAbis[i]]);const transferred=[...cpanConsumerModules(repo,[worker]),...prefixes,join(dir,"wheels"),join(dir,"input.json"),...Object.keys(callers).map(n=>join(dir,n+".py"))],stock={image,...runOfflineLinuxConsumer(worker,[dir,...commands],transferred,image,768)};checkStockPythonJournal(stock,Object.fromEntries(Object.entries(inputs).map(([abi,v])=>[abi,v.opened])),{"tests/fixtures/native-sync-io-clients/consumer.py": callers.original,"verifier:boundary.py": callers.boundary,"verifier:observe.py": callers.observe},route);await writeFile(resolve(destination),canonicalJson(stock),{flag: "wx"});console.log("Executed stock Python Journal "+route+" on both ABIs, callers and physical placements.");
}finally
{await rm(dir,{recursive: true});}
