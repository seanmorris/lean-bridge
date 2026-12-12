/** @file Authenticate and independently replay the current candidate's Ticket and function-field npm installations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareIncomingPackages} from "../tests/helpers/npm-incoming-package.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fiveIdentityPositions} from "./lib/candidate-five-identity-cells.mjs";
import {replayFiveConsumers} from "./lib/candidate-five-replay.mjs";
import {ticketFiles,ticketSuites} from "./lib/candidate-ticket.mjs";
import {inspectTicketHandoff,ticketSourceTree} from "./lib/candidate-ticket-replay.mjs";
import {tariffFiles} from "./lib/candidate-tariff.mjs";
import {applicationFiles} from "./lib/candidate-application-callback.mjs";
import {inspectTariffPass} from "./lib/candidate-tariff-replay.mjs";
import {checkExchangeNpmClient,independentExchangeReact} from "./lib/successor-npm-exchange-clients.mjs";
import {exchangeNpmSuites,exchangeSuiteEvents,npmExchangeLane} from "./lib/successor-npm-exchange-origin.mjs";
import {openRetainedNpmSuite} from "./lib/retained-npm-suite.mjs";
import {compareExchangeInstall} from "./lib/repaired-npm-exchange-controls.mjs";
import {runNamedExchangeBrowsers} from "./lib/successor-npm-exchange-browser.mjs";
import {compareRepairedExchanges} from "./lib/repaired-npm-exchange-deliveries.mjs";
import {installSuccessorNpmSetByName} from "./lib/successor-npm-name-install.mjs";

const args=process.argv.slice(2),early=args[0]==="--after-upload";if(early)args.shift();const repair=args[0]==="--repair";
const [suite,run,jobId,checkout,dest,zip,...extra]=repair?args.slice(1):args;assert.ok(dest&&!extra.length);
const lane=npmExchangeLane(suite,Number(run),Number(jobId),repair),{artifactProduct: candidate,verifier}=lane,cwd=await realpath(checkout),out=resolve(dest);
const git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",candidate+":"+p),hash=x=>sha256(canonicalJson(x));
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const ticket=suite==="ticket",app=suite==="application-callbacks",pkg=ticket?"owned-aggregates":"@example/tariff-quotes",names=ticket?ticketSuites:[suite];
const json=async path=>{const b=await readFile(path),x=JSON.parse(b);assert.equal(b.toString(),canonicalJson(x));return x;};
const files={},sources={},inputs={},lock=JSON.parse(blob("package-lock.json"));
const expected=async p=>{const b=blob(p);assert.deepEqual(await readFile(join(cwd,p)),b);return sha256(b);};
for(const n of names)
{
	files[n]=ticket?ticketFiles(n):app?applicationFiles:tariffFiles;sources[n]={};
	for(const [file,path] of Object.entries(files[n]))sources[n][file]=await expected("tests/fixtures/"+path);
}
if(ticket)for(const p of ["tests/helpers/npm-incoming-package.mjs","tests/helpers/npm-five-installed.mjs","tests/helpers/owned-dotnet-callback-fixture.mjs","tests/fixtures/onboarding/owned-dotnet-callables/Owned.lean"])inputs[p]=await expected(p);
const plainEntry=sha256(execFileSync("git",["show",verifier+":scripts/fixtures/npm-exchange-plain.mjs"],{cwd: new URL("../",import.meta.url)}));
if(dest==="--preflight")
{console.log("Verified "+suite+" public program inputs and pinned plain browser entry");process.exit(0);}
const {a,finish}=openRetainedNpmSuite(lane,exchangeNpmSuites.map(s=>npmExchangeLane(s,lane.run,lane.job,repair)),early);
const expectedEvents=[],once=e=>expectedEvents.push(e);
const parts=await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const o=await json(join(root,"comparison.json")),b=await json(join(root,"by-name.json"));
	assert.deepEqual([o.candidate,o.verifier,o.sources],[candidate,verifier,ticket?sources:sources[suite]]);
	if(ticket)assert.deepEqual(o.inputs,inputs);
	const routes=["ordinary","reviewed"];assert.deepEqual(Object.keys(o.rows).sort(),routes);assert.deepEqual(Object.keys(b.rows).sort(),routes);
	assert.deepEqual([b.scope,b.product,b.verifier,b.suite,b.comparison],[(repair?"repaired":"successor")+"-by-name-npm-exchange",candidate,verifier,suite,hash(o)]);
	once("npm-"+suite+" checked: "+hash(o));once(suite+" public-name replay "+hash(b));
	const rows=[],local={};
	for(const route of routes)
	{
		const rootRoute=join(root,route),obs=o.rows[route],handoff=join(rootRoute,"first/handoff");let first;
		assert.deepEqual(Object.keys(b.rows[route]).sort(),[...names].sort());
		for(const pass of ["first","second"])
		{
			const dir=join(rootRoute,pass),scratch=await mkdtemp(join(tmpdir(),"lb-exchange-replay-"));
			try
			{
				assert.deepEqual(await json(join(dir,"consumers.json")),obs);
				if(ticket)for(const n of names)once(route+" "+pass+" "+n+" installed JS, emitted TS and three engines");
				else once(route+" "+pass+" relocated JS, emitted TS, Chromium, Firefox and WebKit");
				const f=ticket?await inspectTicketHandoff(join(dir,"handoff"),route,await ticketSourceTree(scratch,route,blob),scratch,obs,sources):await inspectTariffPass(dir,route,sources[suite],scratch,app);
				if(first)assert.deepEqual(f,first);else first=f;
			}
			finally
			{await rm(scratch,{recursive: true});}
		}
		const react=await independentExchangeReact(cwd,handoff,pkg,lock);
		if(repair)local[route]={};
		for(const n of names)
		{
			const {report,engines}=ticket?obs[n]:obs,recorded=b.rows[route][n];
			once(route+"/"+n+" closed-feed calls "+hash(recorded));
			const node=await replayFiveConsumers(handoff,report,cwd,o.toolchain,files[n],false,undefined,installSuccessorNpmSetByName);
			checkExchangeNpmClient(recorded,{facts: first,node,react,pkg,report,engines,plainEntry});
			if(repair)
			{
				const browsers=await runNamedExchangeBrowsers({cwd,handoff,files: files[n],pkg,report,engines});
				local[route][n]=compareExchangeInstall(recorded,{receipt: first.receipt,node,browsers});
			}
			if(ticket)first.consumers[n].replay=node;else first.replay=node;
		}
		rows.push(first);
	}
	if(ticket)for(const n of names)assert.deepEqual(compareIncomingPackages(o.rows.ordinary[n].report,o.rows.reviewed[n].report),o.pair);
	return {comparison: hash(o),toolchain: o.toolchain,sources: o.sources,rows,named: b,...ticket?{inputs,pair: o.pair}:{},...repair?{local}:{}};
});
const {job,log,events}=await finish(),ownEvents=exchangeSuiteEvents(events,suite);
for(const e of expectedEvents)assert.equal(ownEvents.filter(v=>v===e).length,1,e);
const hosted={run: lane.run,job: job.id,attempt: 1,conclusion: job.conclusion,suiteConclusion: "success",upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
const r={schemaVersion: 1,scope: (repair?"repaired":"successor")+"-installed-by-name-npm-"+suite,candidate,verifier,suite,hosted,log: sha256(log),...parts};
r.positions=fiveIdentityPositions(r,"npm-"+suite);
if(repair)r.deliveries=compareRepairedExchanges(await readFile(new URL("../docs/evidence/successor-c601940/npm-"+suite+"-exchange-hosted.json",import.meta.url)),r);
const raw=canonicalJson(r);clean();await writeFile(out,raw,{flag: "wx"});console.log(suite+" installed by name: "+sha256(raw));
