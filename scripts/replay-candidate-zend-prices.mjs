/** @file Authenticate original Zend uploads and replay their archive, dependency and cross-language claims. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {applicationContract} from "./lib/candidate-application-callback.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {checkCorpusTap,corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkZendPriceBuilds,zendPriceControl} from "./lib/repaired-zend-price-builds.mjs";
import {referenceDigest} from "./lib/candidate-portable-fields.mjs";
import {openZendPrices} from "./lib/candidate-zend-archives.mjs";
import {checkZendPrices} from "./lib/candidate-zend-fields.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,destination,...extra]=args;assert.ok(checkout && destination && !extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
const [verifier,runId,jobId,candidate]=repair?["94b99564c11c0feac481cb774df11d9535414a2a",49055862942,150895653837,workshopPackageProduct]:["44ec8c53c8d3a8f1247907f8ca0792a84a8aa209",48170642416,147847353664,corpusCandidate];
const tag="zend-prices",routes=["ordinary","reviewed"],prefix=repair?"repaired-":"candidate-",old=repair?await zendPriceControl():null;
assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const rawProgram=git("show",verifier+":scripts/fixtures/candidate-zend-fields/fields.php"),programHash=sha256(rawProgram);
const {prepareStagedQuoteProject}=await load("tests/helpers/staged-quote-project.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{brickMathRepository}=await load("tests/helpers/brick-math.mjs"),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
const scratch=await mkdtemp(join(tmpdir(),"zend-author-")),authors={},sources={},hash=x=>sha256(canonicalJson(x));let brick;
try
{
	for(const route of routes)
	{
		const dir=join(scratch,route);await prepareStagedQuoteProject(dir,route,"php-wasm",{hostFunctions: true});
		authors[route]={tree: (await inspectLeanProject(dir)).sourceTreeSha256,source: sha256(await readFile(join(dir,"Owned.lean"))),review: route==="ordinary"?null:await readFile(join(dir,"api.binding-ir.json"),"utf8")};
		if(repair)authors[route].config=sha256(await readFile(join(dir,"lean-bridge.exports.json")));
		assert.equal(authors[route].source,"a5b7145185c50be1f7984d06b262556e5ef1ec94d67b8c9bab9dbb301b074415");
	}
	const contract=applicationContract(JSON.parse(authors.reviewed.review));for(const a of Object.values(authors))a.contract=contract;
	assert.notEqual(authors.ordinary.tree,authors.reviewed.tree);brick=(await brickMathRepository(join(scratch,"feed"))).package.dist.shasum;
}
finally
{await rm(scratch,{recursive: true});}
const clients=["php-wasm-sync-io-probe/installed-node.mjs","structured-types/tariff-zend-host.mjs","structured-types/tariff-zend-application.php"],observedSources={};
for(const file of [...[...clients,"structured-types/pass-application-quote.lean","onboarding/leased-closure-fields/Owned.lean"].map(p=>"tests/fixtures/"+p),...["php-wasm-tariff-installed","staged-quote-project","php-wasm-graph-packages","php-wasm-io-installed-browser","owned-php-wasm-observer","brick-math","php-wasm-load-matrix"].map(p=>"tests/helpers/"+p+".mjs")])
	sources[file]=sha256(git("show",candidate+":"+file));
for(const n of clients) observedSources[n]=sources["tests/fixtures/"+n];
if(repair)
{assert.deepEqual(sources,old.groups.original.sources);assert.equal(programHash,old.groups.fields.programHash);}
const referenceBytes=await readFile(new URL("../docs/evidence/candidate-226b7fe8/managed-fields.json",import.meta.url));assert.equal(sha256(referenceBytes),referenceDigest);const reference=JSON.parse(referenceBytes);
if(destination==="--preflight")
{console.log("Verified two independent Zend author trees: "+Object.values(authors).map(x=>x.tree).join(", "));process.exit(0);}
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+runId),job=singleAttemptJob(api,run),list=api("runs/"+runId+"/artifacts?per_page=100"),log=corpusApi("jobs/"+jobId+"/logs");
if(repair)assert.deepEqual([run.status,run.conclusion,job.id,list.total_count,list.artifacts.length],["completed","success",jobId,2,2]);
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2)),once=s=>assert.equal(events.filter(m=>m===s).length,1,s);
const steps={original: ["Reproduce both original Zend releases and installed callers","Retain both repeated releases and original installed results"],fields: ["Call the same releases with wasm32 boundary and lifetime cases","Retain callable field observations for every installed VM"]};
const end=run.conclusion==="success"?steps.fields[1]:job.steps.find(s=>s.conclusion==="failure")?.name;
assert.ok(steps.fields.includes(end),"Original releases did not complete, or failure is outside the two field steps");
const read=async p=>{const b=await readFile(p),o=JSON.parse(b);assert.equal(canonicalJson(o),b.toString());return o;};
const pins={},packed={},groups={};let hostTools;
for(const stage of ["original","fields"])
{
	const suite=tag+"-"+stage,uploadStep=steps[stage][1],name=prefix+suite+"-"+candidate+"-"+verifier,matches=list.artifacts.filter(a=>a.name===name);
	if(stage==="fields" && run.conclusion!=="success" && !matches.length)
	{assert.ok(job.steps.some(s=>s.name===uploadStep && s.conclusion!=="success"));continue;}
	assert.equal(matches.length,1);const a=api("artifacts/"+matches[0].id),setup=["Check out verifier","Check out the immutable candidate","Check out the exact Lean runtime sources","Install the pinned PHP-Wasm SDK and both downstream hosts","Build the pinned shared wasm32 runtime",steps.original[0]];
	if(stage==="fields")setup.push(steps.original[1],steps.fields[0]);
	const lane={host: "php-wasm",only: suite,tag: repair?prefix+tag:tag,verifier,run: runId,job: jobId,workflow: prefix+"zend-prices.yml",title: "Installed PHP-Wasm prices in Node and Chromium",setup,execution: end,uploadStep,maxMiB: stage==="original"?32:2,artifactPrefix: prefix,artifactProduct: candidate,requireSuccess: repair};
	checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);assert.ok(setup.every(s=>job.steps.find(x=>x.name===s).number<job.steps.find(x=>x.name===uploadStep).number));
	groups[stage]=await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
		const c=await read(join(root,"comparison.json")),files=["comparison.json"];assert.deepEqual([c.candidate,c.verifier,c.schemaVersion,c.stage,c.programHash,c.sources],[candidate,verifier,1,stage,programHash,sources]);
		for(const k of ["node","chromium","composer","host","hostLock"])assert.match(c.tools[k],/^[0-9a-f]{64}$/u);
		if(stage==="original")
		{
			hostTools=c.tools;assert.deepEqual(Object.keys(c.records).sort(),["first","second"]);
			if(repair)
{
				checkZendPriceBuilds(c.captures,c.records,old);
				for(const {pass,builds} of c.captures)
{
					once(pass+" observed Zend price compiler calls "+hash(builds));
					for(const b of builds)
{const path=pass+"/captures/"+b.route+".json";assert.deepEqual(await read(join(root,path)),b);files.push(path);assert.equal(b.config,authors[b.route].config);}
}
}
			for(const [pass,rec] of Object.entries(c.records))
			{
				const tap=await readFile(join(root,pass,"run.tap"),"utf8");checkCorpusTap(tap,"both installed PHP-Wasm packages round-trip callable fields and directly return a leased callable");
				assert.equal(sha256(tap),rec.tap);files.push(pass+"/run.tap");assert.deepEqual(Object.keys(rec.rows).sort(),routes);
				for(const route of routes)
				{
					const row=rec.rows[route],prefix=pass+"/"+route,obs=await read(join(root,prefix+".json"));checkZendPrices(obs.observations,false);
					assert.deepEqual([obs.route,obs.sources,obs.receiptSha256,obs.bindingIrSha256,obs.reviewedSourceSha256],[route,observedSources,row.receipt,row.identity.bindingIrSha256,row.identity.reviewedSourceSha256]);
					for(const k of ["archives","observer","installed","runtime","observations"])assert.deepEqual(row[k],obs[k]);
					const opened=await openZendPrices(join(root,prefix),row,authors[route],load);files.push(prefix+".json",...[...opened.files,"package-set-receipt.json","package-set-receipt.json.sha256"].map(s=>prefix+"/"+s));once(pass+"/"+route+" installed Zend prices "+hash(row));
					if(pass==="first")packed[route]=opened;else assert.deepEqual(opened,packed[route]);
				}
			}
			assert.deepEqual(c.records.first.rows,c.records.second.rows);assert.notEqual(c.records.first.rows.ordinary.receipt,c.records.first.rows.reviewed.receipt);
		}
		else
		{
			assert.deepEqual(hostTools,c.tools);assert.deepEqual(Object.keys(c.records).sort(),routes);
			for(const [route,r] of Object.entries(c.records))
			{
				const p=groups.original.records.first.rows[route],opened=packed[route];for(const k of ["receipt","archives","installed","observer"])assert.deepEqual(r[k],p[k]);
				checkZendPrices(r.observations,true);for(const {result} of r.observations)assert.deepEqual(reference.groups.jvm.rows[route].facts.java.runs,Array(2).fill(result.rows.map(row=>row.join(",")+"\n").join("")));
				const deps=r.dependencies,host="node_modules/php-wasm",{[host]: hostEntry,...owned}=deps.npm;assert.equal(hostEntry.version,"0.1.0");assert.match(hostEntry.integrity,/^sha512-/u);assert.deepEqual(owned,opened.npmLocks);
				assert.deepEqual(deps.composer.map(x=>x.name).sort(),["brick/math","example/tariff-quotes"]);const dependency=deps.composer.find(x=>x.name==="brick/math");assert.deepEqual(dependency,{name: "brick/math",version: "1.0.0",shasum: brick});
				once(route+" installed Zend fields "+hash(r));
			}
		}
		once(stage+" verified Zend comparison "+hash(c));assert.deepEqual(await nativeArtifactPaths(root),files.sort());return c;
	});
	pins[stage]={upload: a.id,bytes: a.size_in_bytes,digest: a.digest,comparison: hash(groups[stage])};
}
const bytes=canonicalJson({schemaVersion: 1,scope: "installed-"+tag,candidate,verifier,run: runId,job: jobId,attempt: 1,conclusion: run.conclusion,log: sha256(log),pins,packed,groups});
await writeFile(resolve(destination),bytes,{flag: "wx"});console.log("Verified Zend releases and clients: "+Object.keys(groups).join(",")+" "+sha256(bytes));
