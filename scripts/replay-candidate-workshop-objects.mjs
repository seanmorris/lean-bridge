/** @file Authenticate the original threaded Workshop release, reconstruct both authors and replay the installed clients. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {inspectLeanProject} from "../src/analyze/lean-project.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {fiveOriginal} from "./lib/candidate-five-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {inspectWorkshopHandoff,workshopTrees} from "./lib/candidate-workshop-handoff.mjs";
import {checkWorkshopObjectsBrowser,prepareWorkshopObjects,replayWorkshopObjectClients,workshopFiles} from "./lib/candidate-workshop-objects.mjs";
import {checkTariffEngines} from "./lib/candidate-tariff-replay.mjs";

const suite="npm-workshop-objects",args=process.argv.slice(2),successor=args[0]==="--successor",candidate=successor?workshopPackageProduct:corpusCandidate;
const [checkout,id,dest,zip,...extra]=successor?[args[1],args[2],...args.slice(4)]:args;
assert.ok(checkout && id && dest && !extra.length);const output=resolve(dest),saved=zip?resolve(zip):undefined;
const cwd=await realpath(checkout);process.chdir(cwd);const git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const prepare=(await import(pathToFileURL(join(cwd,"tests/helpers/javascript-threaded-host-source.mjs")).href)).prepareThreadedHostProject;
const {a,lane,run,job,log,events}=successor?(await import("./lib/successor-workshop-origin.mjs")).workshopOriginal(id,args[3]):fiveOriginal(suite,id);
const verifier=lane.verifier,blob=p=>git("show",candidate+":"+p),sources={};
for(const n of Object.values(workshopFiles))
{const p="tests/fixtures/javascript-threaded-host-callbacks/"+n,b=blob(p);assert.deepEqual(await readFile(p),b);sources[n]=sha256(b);}
const exact=s=>assert.equal(events.filter(x=>x===s).length,1,s);
const packedAuthorCli="42bf3acc08ad45ffbff5ff47d86b23fc64fe5f09911354d8d9d2a844ae2e28a4";
if(successor)exact("Verified repaired offline author CLI "+packedAuthorCli+" from "+candidate);
await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(c));exact(suite+" checked: "+sha256(raw));
	assert.deepEqual([c.candidate,c.verifier,Object.keys(c.rows).sort()],[candidate,verifier,["ordinary","reviewed"]]);
	assert.match(c.tools.node,/^v22\.\d+\.\d+$/u);assert.match(c.tools.playwright,/^\d+\.\d+\.\d+$/u);const rows=[];
	let named;
	if(successor)
	{
		const data=await readFile(join(root,"by-name.json"));named=JSON.parse(data);assert.equal(data.toString(),canonicalJson(named));exact("Workshop named installations "+sha256(data));
		for(const {route,pass,...record} of named.rows)exact(route+" "+pass+" Workshop named consumers "+sha256(canonicalJson(record)));
	}
	for(const route of ["ordinary","reviewed"])
	{
		const scratch=await mkdtemp(join(tmpdir(),"lb-workshop-author-"));
		try
		{
			const source=join(scratch,"author");await prepareWorkshopObjects(source,route,prepare);
			const tree=(await inspectLeanProject(source)).sourceTreeSha256;assert.equal(tree,workshopTrees[route]);
			const files=(await readdir(source)).sort(),hosts=await readFile(join(source,"lean-bridge.hosts.json"));
			let first;
			for(const pass of ["first","second"])
			{
				const dir=join(root,route,pass),record=await readFile(join(dir,"observations.json")),v=JSON.parse(record);
				assert.deepEqual(record,Buffer.from(canonicalJson(c.rows[route])));exact(route+" "+pass+" installed original object clients "+sha256(record));
				assert.deepEqual((await readdir(join(dir,"author"))).sort(),files);
				for(const file of files) assert.deepEqual(await readFile(join(dir,"author",file)),await readFile(join(source,file)));
				const release=JSON.parse(await readFile(join(dir,"release.json"))),x=await inspectWorkshopHandoff(join(dir,"handoff"),release,route,hosts);
				assert.deepEqual(v.archive,{source: tree,contract: x.contract,receipt: x.receipt,component: x.identity,runtime: x.runtimeIdentity,sdk: release.taskInputsSha256});
				assert.match(v.archive.sdk,/^[a-f0-9]{64}$/u);const b=v.consumers;
				assert.deepEqual([b.publicIr,b.deployed,b.reviewed,b.source,b.receiptSha256,b.sources],[x.publicIr,[x.core,x.main].sort(),x.review,tree,x.receipt,sources]);
				checkTariffEngines(b.engines,checkWorkshopObjectsBrowser);assert.deepEqual(b.engines.chromium.observations,b.browser);
				const facts={...x,engines: b.engines,sdk: v.archive.sdk,observations: sha256(record)};
				if(first) assert.deepEqual(facts,first);else first=facts;
			}
			const b=c.rows[route].consumers,handoff=join(root,route,"first/handoff"),installer=successor?(await import("./lib/successor-npm-name-install.mjs")).installSuccessorNpmSetByName:undefined;
			const replay=await replayWorkshopObjectClients(handoff,b,cwd,blob,c.tools,installer);assert.equal(replay.emitted,b.emitted);
			const row={route,...first,replay};
			if(successor)
			{
				const {independentExchangeReact}=await import("./lib/successor-npm-exchange-clients.mjs");
				row.react=await independentExchangeReact(cwd,handoff,"@lean-bridge/workshop-host-example",JSON.parse(blob("package-lock.json")));
			}
			rows.push(row);
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	for(const k of ["sourceTree","component","receipt","identity"]) assert.notEqual(rows[0][k],rows[1][k],k);
	for(const k of ["runtime","main","runtimeIdentity","sdk"]) assert.equal(rows[0][k],rows[1][k],k);
	clean();const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const result={schemaVersion: 1,scope: (successor?"successor-installed-by-name-":"installed-")+suite,candidate,verifier,hosted,toolchain: c.tools,sources,rows,log: sha256(log),comparison: sha256(raw)};
	if(successor)
	{
		result.packedAuthorCli=packedAuthorCli;result.named=named;const {workshopInstalledPositions}=await import("./lib/successor-workshop-object-positions.mjs");result.positions=workshopInstalledPositions(result);
	}
	const compact=canonicalJson(result);
	await writeFile(output,compact,{flag: "wx"});console.log(suite+" replay: "+sha256(compact));
});
