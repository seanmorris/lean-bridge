/** @file Exercise both released Workshop builds per author from component-only npm installations in all five hosts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct as successorNpmProduct} from "./lib/workshop-package-repair.mjs";
import {inspectWorkshopHandoff,workshopTrees} from "./lib/candidate-workshop-handoff.mjs";
import {checkWorkshopObjectsBrowser,prepareWorkshopObjects,replayWorkshopObjectClients,workshopFiles} from "./lib/candidate-workshop-objects.mjs";
import {checkTariffEngines} from "./lib/candidate-tariff-replay.mjs";
import {installSuccessorNpmSetByName} from "./lib/successor-npm-name-install.mjs";
import {runNamedExchangeBrowsers} from "./lib/successor-npm-exchange-browser.mjs";
import {checkExchangeNpmClient,independentExchangeReact} from "./lib/successor-npm-exchange-clients.mjs";

const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",successorNpmProduct+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),successorNpmProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const fixture="javascript-threaded-host-callbacks/",pkg="@lean-bridge/workshop-host-example",files={},sourceHashes={},lock=JSON.parse(blob("package-lock.json"));
for(const [name,original] of Object.entries(workshopFiles))
{
	const path=fixture+original,file="tests/fixtures/"+path,b=blob(file);assert.deepEqual(b,await readFile(join(cwd,file)));files[name]=path;sourceHashes[name]=sha256(b);
}
const plainEntry=sha256(await readFile(new URL("./fixtures/npm-workshop-plain.mjs",import.meta.url)));
const output=resolve(dest),authors={};process.chdir(cwd);
const {prepareThreadedHostProject}=await import(pathToFileURL(join(cwd,"tests/helpers/javascript-threaded-host-source.mjs")));
const {inspectLeanProject}=await import(pathToFileURL(join(cwd,"src/analyze/lean-project.mjs")));
const work=await mkdtemp(join(tmpdir(),"lb-named-workshop-author-"));
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const dir=join(work,route);await prepareWorkshopObjects(dir,route,prepareThreadedHostProject);
		assert.equal((await inspectLeanProject(dir)).sourceTreeSha256,workshopTrees[route]);
		authors[route]=Object.fromEntries(await Promise.all((await readdir(dir)).map(async name=>[name,await readFile(join(dir,name))])));
	}
}
finally
{await rm(work,{recursive: true});}
if(dest==="--preflight")
{console.log("Verified original Workshop JS, TypeScript, React, worker and host declarations");process.exit(0);}
const historical=dest==="--frozen-control",product=historical?corpusCandidate:successorNpmProduct,verifier=historical?"4b3315331df47f1d045805d1b807b3bc80279035":process.env.GITHUB_SHA;
assert.match(verifier,/^[a-f0-9]{40}$/u);
const inspect=async root=>{
	const bytes=await readFile(join(root,"comparison.json")),original=JSON.parse(bytes);
	assert.deepEqual([bytes.toString(),original.candidate,original.verifier,Object.keys(original.rows).sort()],[canonicalJson(original),product,verifier,["ordinary","reviewed"]]);
	const rows=[];
	for(const route of ["ordinary","reviewed"])
	{
		let previous;
		for(const pass of ["first","second"])
		{
			const dir=join(root,route,pass),handoff=join(dir,"handoff"),observed=await readFile(join(dir,"observations.json"));
			assert.equal(observed.toString(),canonicalJson(original.rows[route]));const {archive,consumers}=original.rows[route];
			const release=JSON.parse(await readFile(join(dir,"release.json"))),author=join(dir,"author");assert.deepEqual((await readdir(author)).sort(),Object.keys(authors[route]).sort());
			for(const [name,source] of Object.entries(authors[route]))assert.deepEqual(await readFile(join(author,name)),source);
			const facts=await inspectWorkshopHandoff(handoff,release,route,authors[route]["lean-bridge.hosts.json"]);
			assert.deepEqual([archive.source,archive.receipt,archive.runtime,archive.contract],[workshopTrees[route],facts.receipt,facts.runtimeIdentity,facts.contract]);
			checkTariffEngines(consumers.engines,checkWorkshopObjectsBrowser);
			assert.deepEqual([consumers.publicIr,consumers.source,consumers.receiptSha256,consumers.deployed],[facts.publicIr,facts.sourceTree,facts.receipt,[facts.core,facts.main].sort()]);
			const report={...consumers,sourceHashes,installedBytes: consumers.deployed};
			const node=await replayWorkshopObjectClients(handoff,consumers,cwd,blob,original.tools,installSuccessorNpmSetByName);
			assert.equal(node.emitted,consumers.emitted);assert.equal(node.relocated,true);
			const browsers=await runNamedExchangeBrowsers({cwd,handoff,files,pkg,report,engines: consumers.engines,workshop: true});
			const named={node,browsers,receipt: facts.receipt},react=await independentExchangeReact(cwd,handoff,pkg,lock);
			checkExchangeNpmClient(named,{facts,node,react,pkg,report,engines: consumers.engines,plainEntry,reactEntry: "object-react.mjs"});
			const row={facts,observed: sha256(observed),named};if(previous)assert.deepEqual(row,previous);previous=row;
			rows.push({route,pass,...row});console.log(route+" "+pass+" Workshop named consumers "+sha256(canonicalJson(row)));
		}
	}
	clean();
	if(historical)
	{console.log("Both historical Workshop releases and their rebuilds passed all five profiles; zero successor evidence");return;}
	const record=canonicalJson({schemaVersion: 1,product,verifier,comparison: sha256(bytes),sourceHashes,plainEntry,rows});
	await writeFile(join(root,"by-name.json"),record,{flag: "wx"});console.log("Workshop named installations "+sha256(record));
};
if(historical)await withBoundedCandidateArchive({id: 16196062332,size_in_bytes: 3306504,digest: "sha256:14e4890e4c0ab012d672b829993938faf3439c2b81c86e84386ae28a9793da7e"},null,64,inspect);
else await inspect(await realpath(output));
