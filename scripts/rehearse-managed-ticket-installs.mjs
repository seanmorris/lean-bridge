/** @file Independently compile and run the four installed Ticket field callers from one authenticated historical upload at a time. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {access,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {checkHistoricalTicketInstalls} from "./lib/managed-ticket-control-inventory.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);
const container=process.env.LEAN_BRIDGE_TICKET_REPLAY_CONTAINER,cache=process.env.LEAN_BRIDGE_TICKET_ARCHIVES;
const docker=(...args)=>execFileSync("docker",args,{encoding: "utf8",timeout: 900000,maxBuffer: 8<<20});
if(container)
{
	assert.match(container,/^[a-f0-9]{64}$/u);const [c]=JSON.parse(docker("inspect",container));
	assert.deepEqual([c.Id,c.State.Running,c.HostConfig.NetworkMode,c.HostConfig.Privileged,c.Mounts.length,c.Config.Labels["leanbridge.suite"]],[container,true,"none",false,0,"vo1224-managed-ticket"]);
	assert.ok(c.HostConfig.NanoCpus>0&&c.HostConfig.NanoCpus<=1e9);
	for(const file of ["scripts/run-candidate-managed-fields.mjs","scripts/lib/managed-ticket-resolution.mjs",...["Fields.cs","Fields.java","Fields.kt","fields.php"].map(f=>"scripts/fixtures/candidate-managed-fields/"+f)])
		assert.equal(docker("exec",container,"sha256sum","/verifier/"+file).split(" ")[0],sha256(await readFile(new URL("../"+file,import.meta.url))));
}
const cwd=await realpath(checkout),raw=await readFile(new URL("../docs/evidence/successor-c601940/managed-exchange-hosted.json",import.meta.url));
assert.equal(sha256(raw),"cf41529ac5789876d3b7914e382792667fd858dfbbff1e60da45e86a892defab");const old=JSON.parse(raw);
const log=corpusApi("jobs/"+old.job+"/logs");assert.equal(sha256(log),old.log);
const events=log.toString().split(/\r?\n/u).map(s=>s.slice(s.indexOf("Z ")+2)),rows={};
for(const route of ["ordinary","reviewed"])
{
	const p=old.pins[route],a=JSON.parse(corpusApi("artifacts/"+p.upload));assert.deepEqual([a.name,a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.size_in_bytes,a.digest],["candidate-managed-exchange-"+route+"-"+old.candidate+"-"+old.verifier,false,old.run,old.verifier,p.bytes,p.digest]);
	checkUploadEvent(events,a);
	let saved=null;
	if(cache)
	{
		const path=join(await realpath(cache),route+".zip");try
		{await access(path);saved=path;}catch(e)
		{if(e.code!=="ENOENT")throw e;}
	}
	rows[route]=await withBoundedCandidateArchive(a,saved,240,async root=>{
		const scratch=await mkdtemp(join(tmpdir(),"lb-exchange-observations-")),results={};
		const remote=container?docker("exec",container,"mktemp","-d","/tmp/lb-ticket-client-XXXXXXXX").trim():null;
		try
		{
			if(container)
{assert.match(remote,/^\/tmp\/lb-ticket-client-[a-zA-Z0-9]{8}$/u);docker("cp",root+"/.",container+":"+remote);}
			for(const group of ["dotnet","php","jvm"])
			{
				const out=join(scratch,group),env={...process.env};delete env.GITHUB_TOKEN;delete env.GH_TOKEN;
				let bytes;
				if(container)
				{
					const result=remote+"/"+group;console.log(docker("exec","-w","/product",container,"node","/verifier/scripts/run-candidate-managed-fields.mjs","--historical-control","/product",group,remote,result,route).trim());
					bytes=docker("exec",container,"cat",result+"/report.json");
				}
				else
				{
					process.stdout.write(runCleanStockApplication(process.execPath,[fileURLToPath(new URL("./run-candidate-managed-fields.mjs",import.meta.url)),"--historical-control",cwd,group,root,out,route],{cwd,env,timeout: 900000}));
					bytes=await readFile(join(out,"report.json"));
				}
				const record=JSON.parse(bytes);assert.equal(record.scope,"historical-installed-ticket-control");results[group]=record;
			}
			return results;
		}
		finally
		{
			if(remote&&/^\/tmp\/lb-ticket-client-[a-zA-Z0-9]{8}$/u.test(remote))docker("exec",container,"node","-e","require('fs').rmSync(process.argv[1],{recursive:true})",remote);
			await rm(scratch,{recursive: true});
		}
	});
}
const result={scope: "historical-managed-ticket-installs",parent: sha256(raw),rows};checkHistoricalTicketInstalls(raw,result);
const data=canonicalJson(result);await writeFile(dest,data,{flag: "wx"});console.log("Historical Ticket installs "+sha256(data));
