/** @file Reinstall both original Workshop builds without Lean and observe immediate exceptions and recovery on five hosts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {inspectWorkshopHandoff} from "./lib/candidate-workshop-handoff.mjs";
import {workshopOriginal} from "./lib/successor-workshop-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {repairedWorkshopCases} from "./lib/workshop-package-repair-observations.mjs";
import {replayFiveConsumers} from "./lib/candidate-five-replay.mjs";
import {installSuccessorNpmSetByName} from "./lib/successor-npm-name-install.mjs";
import {runNamedExchangeBrowsers} from "./lib/successor-npm-exchange-browser.mjs";
import {independentExchangeReact} from "./lib/successor-npm-exchange-clients.mjs";
import {workshopIoCases,immediateWorkshopIo,ioClientHashes,ioPkg,ioResult,ioPlain,ioObservation} from "./lib/repaired-workshop-io.mjs";
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout),parent=await readFile(new URL("../docs/evidence/package-repair-f3376a0/npm-workshop-objects-hosted.json",import.meta.url));
repairedWorkshopCases(parent);const p=JSON.parse(parent),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),p.candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const origin=workshopOriginal(p.hosted.run,p.hosted.job),{a}=origin;
assert.deepEqual([a.id,a.size_in_bytes,a.digest,sha256(origin.log)],[p.hosted.upload,p.hosted.bytes,p.hosted.digest,p.log]);assert.equal(sha256(await readFile(new URL("./fixtures/npm-workshop-plain.mjs",import.meta.url))),ioPlain);
const sources={...ioClientHashes,...Object.fromEntries(["object-node.mjs","object-react.mjs","object-worker.mjs"].map(n=>[n,p.sources[n]]))};
const files=Object.fromEntries(Object.keys(sources).map(n=>[n,n])),lock=JSON.parse(git("show",p.candidate+":package-lock.json"));
const require=createRequire(join(cwd,"package.json"));assert.equal(process.version,p.toolchain.node);assert.equal(require("playwright/package.json").version,p.toolchain.playwright);
const resolveSource=n=>Object.hasOwn(ioClientHashes,n)?fileURLToPath(new URL("../tests/fixtures/repaired-workshop-io/"+n,import.meta.url)):join(cwd,"tests/fixtures/javascript-threaded-host-callbacks",n);
for(const [n,h] of Object.entries(sources))assert.equal(sha256(await readFile(resolveSource(n))),h,n);
const rows=await withBoundedCandidateArchive(a,null,64,async root=>{
	const observations=[];delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	for(const row of p.rows)for(const pass of ["first","second"])
	{
		const {route}=row,at=join(root,route,pass),handoff=join(at,"handoff"),f=await inspectWorkshopHandoff(handoff,JSON.parse(await readFile(join(at,"release.json"))),route,await readFile(join(at,"author/lean-bridge.hosts.json")));
		for(const [k,v] of Object.entries(f))assert.deepEqual(v,row[k]);
		const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),component=receipt.packages.find(x=>x.role==="component"),raw=await readFile(join(handoff,component.artifacts[0].path));
		assert.equal(sha256(raw),f.component);const tar=readClosedPackageTarGz(raw,{root: "package",maxInput: 16<<20,maxBytes: 32<<20}),ir=tar.get("metadata/binding-ir.json");
		assert.equal(sha256(ir),f.publicIr);const site=immediateWorkshopIo(JSON.parse(ir));
		const report={receiptSha256: f.receipt,node: ioResult,typescript: ioResult,sourceHashes: sources,installedBytes: [f.core,f.main].sort()};
		const node=await replayFiveConsumers(handoff,report,cwd,p.toolchain,files,true,resolveSource,installSuccessorNpmSetByName);console.log(route+" "+pass+": immediate IO passed Node and strict TypeScript before and after moving");
		const expectations=Object.fromEntries(["chromium","firefox","webkit"].map(k=>[k,{observations: ioObservation}]));
		const browsers=await runNamedExchangeBrowsers({cwd,handoff,files,pkg: ioPkg,report,engines: expectations,workshop: true,resolveSource});
		const restoredReact=await independentExchangeReact(cwd,handoff,ioPkg,lock);
		observations.push({route,pass,receipt: f.receipt,component: f.component,runtime: f.runtime,publicIr: f.publicIr,declarations: f.declarations,site,named: {node,browsers,receipt: f.receipt},restoredReact});
		console.log(route+" "+pass+": immediate IO passed page, React and worker in all three engines before and after moving");
	}
	return observations;
});
clean();const r={scope: "reinstalled-immediate-workshop-io",product: p.candidate,parent: sha256(parent),hosted: p.hosted,sources,toolchain: p.toolchain,rows};
const positions=workshopIoCases(parent,r),bytes=canonicalJson({...r,positions});await writeFile(out,bytes,{flag: "wx"});console.log(positions.length+" installed cases: "+sha256(bytes));
