/** @file Install each original full nominal wheel by name on both stock Python floors in an offline, source-free guest. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {openStockPythonNominal,checkStockPythonNominal} from "./lib/stock-python-nominal.mjs";
import {pythonJournalStockTools} from "./lib/stock-python-journal.mjs";
import {cpanConsumerModules,runOfflineLinuxConsumer} from "./lib/repaired-perl-tariff-container.mjs";
const [stage,route,destination,...extra]=process.argv.slice(2);assert.ok(["ordinary","reviewed"].includes(route)&&destination&&!extra.length);const root=await realpath(stage),folder=join(root,route),data=JSON.parse(await readFile(join(folder,"data.json"))),opened=await openStockPythonNominal(join(folder,"handoff"),data,route),p=data.receipt.packages[0],a=p.artifacts[0],item={name: p.name,version: p.version,file: basename(a.path),sha256: a.sha256,requested: true},dir=await mkdtemp(join(tmpdir(),"lb-stock-python-nominal-"));try
{
	await mkdir(join(dir,"wheels"));await copyFile(join(folder,"handoff",a.path),join(dir,"wheels",item.file));const callers={};for(const name of ["consumer","boundary","observe"])
	{
		const raw=await readFile(name==="consumer"?join(root,"consumer.py"):new URL("../tests/fixtures/candidate-python-nominal/"+name+".py",import.meta.url));callers[name]=sha256(raw);await writeFile(join(dir,name+".py"),raw,{flag: "wx"});
	}assert.equal(callers.consumer,"70549c817badd62a4945676c0cc042112d63c5c2eb4f0c719e749e0515ff204b");const libraries=Object.fromEntries(Object.entries(opened.facts.libraries).map(([n,h])=>["lean_nominalprimitivesubtypes/native/linux-x64/"+n,h]));await writeFile(join(dir,"input.json"),canonicalJson({route,archives: [item],selected: {"311": [item],"312": [item]},libraries: {"311": libraries,"312": libraries},files: {"311": opened.files,"312": opened.files},callers}),{flag: "wx"});const tools=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);assert.equal(tools.length,2);const commands=await Promise.all(tools.map(p=>realpath(p))),prefixes=[...new Set(commands.map(p=>{assert.equal(dirname(p).split("/").at(-1),"bin");const prefix=dirname(dirname(p));assert.ok(prefix.split("/").filter(Boolean).length>=3);return prefix;}))];for(const [i,command] of commands.entries())assert.deepEqual({python: sha256(await readFile(command)),pythonLibrary: sha256(await readFile(join(dirname(dirname(command)),"lib","libpython"+(i===0?"3.11":"3.12")+".so.1.0")))},pythonJournalStockTools[["311","312"][i]]);const repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-python-nominal-host.mjs"),image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",transferred=[...cpanConsumerModules(repo,[worker]),...prefixes,join(dir,"wheels"),join(dir,"input.json"),...Object.keys(callers).map(n=>join(dir,n+".py"))],stock={image,...runOfflineLinuxConsumer(worker,[dir,...commands],transferred,image,768)};assert.equal(stock.route,route);assert.deepEqual(stock.callers,callers);checkStockPythonNominal(stock,opened,route);await writeFile(resolve(destination),canonicalJson(stock),{flag: "wx"});console.log("Executed installed Python nominal "+route+" on both interpreters, both callers and both placements.");
}finally
{await rm(dir,{recursive: true});}
