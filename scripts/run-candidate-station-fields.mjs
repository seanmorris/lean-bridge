/** @file Run both frozen Station.Panel applications with each author route in two disjoint build roots. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {stationHash as hash,stationInputs,stationLanes} from "./lib/candidate-station-fields.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);
const cwd=await realpath(checkout),preflight=dest==="--preflight",output=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd});
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};
const verifier=process.env.GITHUB_SHA,save=(path,v)=>writeFile(path,canonicalJson(v),{flag: "wx"}),get=p=>git("show","HEAD:"+p);
guard();if(!preflight)
{
	assert.equal(process.env.GITHUB_ACTIONS,"true");assert.match(verifier,/^[a-f0-9]{40}$/u);
	assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));assert.equal(output,join(process.env.GITHUB_WORKSPACE,"station-fields"));await mkdir(output);
}
/**
 * Prepare the Station field application for one target.
 *
 * @param lane - Target-specific installation and verification settings.
 * @param root - Root of the isolated build or deployment.
 * @param options - Inputs and settings for the selected operation.
 */
async function stage(lane,root,options)
{
	const {inputs}=options,s=stationLanes[lane],entry=join(root,inputs.test),helpers=dirname(entry);await mkdir(helpers,{recursive: true});
	await symlink(join(cwd,"src"),join(root,"src"),"dir");
	for(const h of ["offline-author-cli","lake-workspace",...s.helpers])await symlink(join(cwd,"tests/helpers/"+h+".mjs"),join(helpers,h+".mjs"));
	await writeFile(entry,get(inputs.test),{flag: "wx"});const url=p=>JSON.stringify(pathToFileURL(join(cwd,p)).href);
	const observer=JSON.stringify(new URL("./lib/candidate-station-field-observer.mjs",import.meta.url).href);
	const module=join(helpers,"native-effect-consumers.mjs");
	await writeFile(module,["import {runNativeTool as run} from "+url("tests/helpers/native-effect-consumers.mjs")+";"
		, "import {retainPackageSetEvidence as retain} from "+url("tests/helpers/package-set.mjs")+";"
		, "import {observeStationTools as observe} from "+observer+";"
		, "export const runNativeTool=observe({run,retain,..."+JSON.stringify({lane,...options})+"});"].join("\n"),{flag: "wx"});
	assert.equal(typeof (await import(pathToFileURL(module))).runNativeTool,"function");return entry;
}
/**
 * Run the Station field trials for a downstream target.
 *
 * @param lane - Target-specific installation and verification settings.
 */
async function suite(lane)
{
	const inputs=stationInputs(lane,get),s=stationLanes[lane],scratch=await mkdtemp(join(tmpdir(),"lb-station-field-"));
	try
	{
		for(const [p,d] of Object.entries(inputs.sources))assert.equal(sha256(await readFile(join(cwd,p))),d,p);
		if(preflight)
		{
			await stage(lane,join(scratch,"test"),{inputs,trial: "/unused",temporary: scratch,ruby: "/unused/ruby",php: "/unused/php"});
			console.log(lane+" station field inputs verified "+hash(inputs));return;
		}
		const php=await realpath(process.env.LEAN_BRIDGE_PHP),ruby=await realpath(process.env.LEAN_BRIDGE_RUBY),composer=await realpath(process.env.LEAN_BRIDGE_COMPOSER);
		const tools={
			php: sha256(await readFile(php))
			, ruby: sha256(await readFile(ruby))
			, composer: sha256(await readFile(composer))
			, phpVersion: execFileSync(php,["-n","-r","echo PHP_VERSION;"],{encoding: "utf8"})
			, rubyVersion: execFileSync(ruby,["-e","print RUBY_DESCRIPTION"],{encoding: "utf8"})};
		assert.match(tools.phpVersion,/^8\.3\./u);assert.match(tools.rubyVersion,/^ruby 3\.3\.12 /u);
		const root=join(output,lane),control=join(root,"control"),trials=[];await mkdir(control,{recursive: true});
		for(const pass of ["first","second"])
		{
			const temporary=join(scratch,pass),trial=join(root,pass),reports=join(control,pass);for(const d of [temporary,trial,reports])await mkdir(d);
			const file=await stage(lane,join(scratch,pass+"-test"),{inputs,trial,temporary,ruby,php});
			const env={...process.env
				, TMPDIR: temporary
				, LEAN_BRIDGE_CACHE: "off"
				, LEAN_BRIDGE_RUBY: ruby
				, LEAN_BRIDGE_RUBY_HOST_RECORD_TEST: "1"
				, LEAN_BRIDGE_PHP_HOST_INTERPRETERS: php
				, LEAN_BRIDGE_COMPOSER: composer
				, ["LEAN_BRIDGE_"+lane.toUpperCase()+"_HOST_RECORD_EVIDENCE"]: reports};
			console.log(lane+" station fields "+pass+" started");
			let tap;try
			{tap=execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1",file],{cwd,env,timeout: 32*60_000,maxBuffer: 5<<20});}
			catch(e)
			{if(e.stdout)await writeFile(join(reports,"run.tap"),e.stdout,{flag: "wx"});console.error(String(e.stdout??"").slice(-10000));throw e;}
			checkCorpusTap(tap.toString(),s.test);await writeFile(join(reports,"run.tap"),tap,{flag: "wx"});
			const routes={};for(const route of ["ordinary","reviewed"])
			{
				const d=join(trial,route),w=JSON.parse(await readFile(join(d,"installed.json"))),r=JSON.parse(await readFile(join(reports,route+".execution.json")));
				const raw=await readFile(join(reports,route+".package-set.json"));assert.deepEqual(raw,await readFile(join(d,"handoff/package-set-receipt.json")));
				assert.deepEqual([r.route,r.consumerSha256,r.reviewedSourceSha256,r.packageSetSha256],[route,inputs.clients[s.host].sha256,route==="ordinary"?null:inputs.reviewedInput,sha256(raw)]);
				if(lane==="php")assert.deepEqual(r.runs,[{version: tools.phpVersion,observed: s.output}]);else assert.deepEqual([r.rubyVersion,r.observed],[tools.rubyVersion,s.output]);
				assert.deepEqual([w.first,w.second,w.client,w.facts.receipt,w.installedFiles,w.interpreter,w.sourceRemoved,w.producerRemoved,w.previousInstallAbsent],
					[s.output,s.output,r.consumerSha256,sha256(raw),w.facts.files,tools[lane],true,true,true]);
				routes[route]={install: hash(w),receipt: w.facts.receipt,archive: w.facts.archive.sha256,report: hash(r)};console.log(lane+"/"+pass+"/"+route+" verified "+hash(routes[route]));
			}
			assert.notEqual(routes.ordinary.receipt,routes.reviewed.receipt);trials.push({pass,tap: sha256(tap),routes});guard();
		}
		assert.deepEqual(trials[0].routes,trials[1].routes);
		const comparison={candidate,verifier,lane,inputs,tools,trials};await save(join(control,"comparison.json"),comparison);
		console.log("Verified installed "+lane+" station fields "+hash(comparison));
	}finally
	{await rm(scratch,{recursive: true});}
}
const failures=[];for(const lane of Object.keys(stationLanes))
{try
{await suite(lane);}catch(e)
{failures.push(lane);console.error(e.stack??e);}}
assert.deepEqual(failures,[],"not all public Station.Panel applications qualified");
