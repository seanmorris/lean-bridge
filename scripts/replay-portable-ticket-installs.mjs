/** @file Reinstall the exact Ticket wheel, gem and crate by name and run the original field and ownership clients. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {isAbsolute,join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {portableExchangeHosts} from "./lib/candidate-portable-exchange.mjs";
import {portableBaseDigest} from "./lib/successor-portable-resume.mjs";
import {portableBaseObservation,portableRepairDigest,successorExchangeObservation} from "./lib/successor-exchange-observations.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkPortableTicketPrograms} from "./lib/repaired-portable-ticket-inputs.mjs";
import {checkNamedPortableTickets} from "./lib/repaired-portable-ticket-installs.mjs";
const [mode,product,dest,file,...rest]=process.argv.slice(2),historical=mode==="--controls";assert.ok(dest&&!rest.length&&(historical?!file:mode==="--repair"&&file));
const cwd=await realpath(product),git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const evidence=f=>readFile(new URL("../docs/evidence/"+f,import.meta.url));
const raw=historical?await evidence("successor-c601940/portable-exchange-base-hosted.json"):await readFile(file),parent=JSON.parse(raw);
assert.equal(raw.toString(),canonicalJson(parent));let fieldSources,reports;
if(historical)
{
	assert.equal(sha256(raw),portableBaseDigest);portableBaseObservation(parent);
	const fields=await evidence("successor-c601940/portable-fields-hosted.json");assert.equal(sha256(fields),portableRepairDigest);({sources: fieldSources,reports}=JSON.parse(fields));
}
else
{
	assert.deepEqual([parent.run,parent.job],[49005766242,150732849838]);successorExchangeObservation("portable",parent,true);({sources: fieldSources,reports}=parent.fields);
}
const programs={},fixture=f=>readFile(new URL("./fixtures/"+f,import.meta.url),"utf8");
for(const [host,[,ext]] of Object.entries(portableExchangeHosts))
{
	const src=name=>git("show",parent.candidate+":tests/fixtures/structured-types/tariff-"+name+"."+ext).toString();
	programs[host]={application: src("application-function"),observer: src("incoming-observer"),tickets: host==="rust"?await fixture("candidate-ticket-exchange.rs"):src("ticket-application"),fields: await fixture("candidate-portable-fields/fields."+ext)};
	assert.equal(sha256(programs[host].fields),fieldSources[host]);
}
checkPortableTicketPrograms(fieldSources,programs.rust.tickets);
const wrap=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");assert.ok(Array.isArray(wrap)&&wrap.every(v=>typeof v==="string")&&(!wrap.length||isAbsolute(wrap[0])));
const tools={python: JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS),ruby: [process.env.LEAN_BRIDGE_RUBY],rust: [process.env.LEAN_BRIDGE_RUSTC]};
assert.deepEqual(Object.values(tools).map(a=>a.length),[2,1,1]);assert.ok(Object.values(tools).flat().every(isAbsolute));
const env=Object.fromEntries(["PATH","TMPDIR","LEAN_BRIDGE_PYTHON_TYPING_WHEELS","LEAN_BRIDGE_RUBY","LEAN_BRIDGE_GEM","LEAN_BRIDGE_RUSTC","LEAN_BRIDGE_CARGO","LEAN_BRIDGE_SCRIPTING_RUNNER_JSON"].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
const log=corpusApi("jobs/"+parent.job+"/logs");assert.equal(sha256(log),parent.log);
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const open=(key,action)=>{
	const pin=parent.pins[key],a=JSON.parse(corpusApi("artifacts/"+pin.upload));
	assert.deepEqual([a.name,a.id,a.size_in_bytes,a.digest,a.workflow_run.id,a.workflow_run.head_sha,a.expired],["candidate-portable-exchange-"+key+"-"+parent.candidate+"-"+parent.verifier,pin.upload,pin.bytes,pin.digest,parent.run,parent.verifier,false]);
	checkUploadEvent(events,a);return withBoundedCandidateArchive(a,null,key==="vendor"?96:240,action);
};
const rows={},script=fileURLToPath(new URL("./reinstall-portable-ticket-host.mjs",import.meta.url));
await open("vendor",async vendor=>{
	for(const route of ["ordinary","reviewed"])await open(route,async handoff=>{
		const packed=parent.packed[route],hosts={};
		for(const host of Object.keys(tools))
		{
			const facts=parent.callers[host].facts[route][host],results=[];
			for(const [floor,tool] of tools[host].entries())
			{
				const [bin,...args]=[...host==="rust"?[]:wrap,process.execPath,script,cwd,handoff,join(vendor,route),host,tool];
				const input=canonicalJson({packed,facts,programs: programs[host],fieldHash: fieldSources[host],floor});
				results.push(JSON.parse(runCleanStockApplication(bin,args,{cwd,env,input,maxBuffer: 2<<20,timeout: 480000})));
			}
			hosts[host]=results;console.log(route+"/"+host+": original exchange, Ticket and field callers passed from both install locations");
		}
		rows[route]=hosts;
	});
});
clean();const result=canonicalJson({scope: historical?"historical-named-portable-ticket-installs":"repaired-named-portable-ticket-installs",candidate: parent.candidate,parent: sha256(raw),rows});
checkNamedPortableTickets(parent,reports,JSON.parse(result),historical);
await writeFile(dest,result,{flag: "wx"});console.log("Named portable Ticket installs "+sha256(result));
