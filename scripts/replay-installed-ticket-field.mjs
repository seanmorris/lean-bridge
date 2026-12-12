/** @file Run the resource-field contract in the two installed Ticket exchange releases without building Lean again. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {verifyIncomingFunction} from "../tests/helpers/npm-incoming-package.mjs";
import {fieldFiles} from "./lib/candidate-ticket-field-receipt.mjs";
import {ticketFieldContract,ticketFieldResult} from "./lib/candidate-ticket-field.mjs";
import {inspectFiveHandoff} from "./lib/candidate-five-handoff.mjs";
import {replayFiveConsumers} from "./lib/candidate-five-replay.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {npmExchangeLane,npmExchangeOriginal} from "./lib/successor-npm-exchange-origin.mjs";
import {installSuccessorNpmSetByName} from "./lib/successor-npm-name-install.mjs";
import {runNamedExchangeBrowsers} from "./lib/successor-npm-exchange-browser.mjs";
import {exchangeParents} from "./lib/repaired-npm-exchange-controls.mjs";
import {compareRepairedExchanges} from "./lib/repaired-npm-exchange-deliveries.mjs";
import {installedTicketFieldPositions,ticketFieldCallerPin} from "./lib/repaired-ticket-field.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [mode,product,out,donorPath,...rest]=process.argv.slice(2),control=mode==="--controls";assert.ok((control||mode==="--repair")&&out&&!rest.length&&Boolean(donorPath)!==control);
const cwd=await realpath(product),git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const old=await readFile(new URL("../docs/evidence/successor-c601940/npm-ticket-exchange-hosted.json",import.meta.url));assert.equal(sha256(old),exchangeParents.ticket);
const donor=control?old:await readFile(donorPath),p=JSON.parse(donor);if(!control)assert.deepEqual(compareRepairedExchanges(old,p),p.deliveries);
const caller=await readFile(new URL("../docs/evidence/candidate-226b7fe8/npm-ticket-field.json",import.meta.url));assert.equal(sha256(caller),ticketFieldCallerPin);
const reference=JSON.parse(caller).report,h=p.hosted,lane=npmExchangeLane("ticket",h.run,h.job,!control),{a,log}=npmExchangeOriginal(lane);
assert.deepEqual([a.id,a.size_in_bytes,a.digest,sha256(log)],[h.upload,h.bytes,h.digest,p.log]);
const resolveSource=f=>f.startsWith("candidate-ticket-field/")?fileURLToPath(new URL("../tests/fixtures/"+f,import.meta.url)):join(cwd,"tests/fixtures",f);
const sources=Object.fromEntries(await Promise.all(Object.entries(fieldFiles).map(async([f,path])=>[f,sha256(await readFile(resolveSource(path)))])));assert.deepEqual(sources,reference.sources);
const rows=[];await withBoundedCandidateArchive(a,null,80,async root=>{
	for(const f of p.rows)
	{
		const {route}=f,scratch=await mkdtemp(join(tmpdir(),"ticket-field-reinstall-"));
		try
		{
			let first;for(const pass of ["first","second"])
			{
				const dir=join(root,route,pass),obs=JSON.parse(await readFile(join(dir,"consumers.json"))).ticket.report;
				assert.equal(sha256(canonicalJson(obs)),f.consumers.ticket.report);
				const seen=await inspectFiveHandoff(join(dir,"handoff"),obs,route,f.sourceTree,join(scratch,pass),{name: "owned-aggregates",verify: verifyIncomingFunction,contract: ticketFieldContract});
				for(const [key,value] of Object.entries(seen))if(key!=="contract")assert.deepEqual(f[key],value,key);
				if(first)assert.deepEqual(first,seen);else first=seen;
			}
			const handoff=join(root,route,"first/handoff"),node=ticketFieldResult(false);
			const report={receiptSha256: f.receipt,node,typescript: node,sourceHashes: sources,installedBytes: [f.core,f.main].sort()};
			const named=await replayFiveConsumers(handoff,report,cwd,p.toolchain,fieldFiles,false,resolveSource,installSuccessorNpmSetByName);
			const observations={page: node,react: ticketFieldResult(true),worker: ticketFieldResult(true)};
			const engines=Object.fromEntries(["chromium","firefox","webkit"].map(k=>[k,{observations}]));
			const browsers=await runNamedExchangeBrowsers({cwd,handoff,files: fieldFiles,pkg: "owned-aggregates",report,engines,resolveSource});
			rows.push({route,receipt: f.receipt,contract: first.contract,named,browsers});console.log(route+": installed Ticket field, lease rejections and recovery passed in all five hosts");
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
});
const r={scope: control?"historical-ticket-field-installs":"repaired-ticket-field-installs",product: p.candidate,donor: sha256(donor),hosted: h,sources,rows};
const positions=installedTicketFieldPositions(old,donor,caller,r,control);clean();await writeFile(out,canonicalJson({...r,positions}),{flag: "wx"});
