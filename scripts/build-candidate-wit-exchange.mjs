/** @file Rebuild the frozen public Workshop task/callback package from ordinary and independently reviewed author inputs. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopProduct} from "./lib/wit-object-product.mjs";
import {captureWitObjectBuild} from "./lib/repaired-wit-object-builds.mjs";

const [checkout,output,mode,...extra]=process.argv.slice(2),product=workshopProduct(mode);
assert.ok(checkout && output && !extra.length);
const candidate=await realpath(checkout),dest=resolve(output),run=promisify(execFile);
process.chdir(candidate);
const git=async(...args)=>(await run("git",args,{cwd: candidate})).stdout;
assert.equal((await git("rev-parse","HEAD")).trim(),product);
assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
const load=n=>import(pathToFileURL(join(candidate,n)));
const {prepareStaticWorkerProject}=await load("tests/helpers/static-worker-project.mjs");
const {extendWitApplication}=await load("tests/helpers/wit-application-project.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const fixture=new URL("../tests/fixtures/candidate-wit-exchange/workshop.binding-ir.json",import.meta.url);
const historical=JSON.parse(await git("show",product+":docs/evidence/wit-host-object-positions-20261126/reviewed.json"));
const review=sha256(await readFile(fixture));
assert.deepEqual([historical.reviewed,historical.archive,historical.receipt],[review,"58178d4d494e428ba0153ff9c3dbbc156db9f5af1dddbe7ee2ed883b81e5cb06","8228988f28bb93467caa6717a73381b701471e07c4d12f7e0c5bb0361d058129"]);
const trees={ordinary: "e969546855aecec1b1275559029917a15a2ad903439503cb8567260642f8836f",reviewed: "9100010811fdc349a573153ca84b32fec17b6404267fdceb33221aaf9256dfb1"},rows={};
const preflight=output==="--preflight",captures={};if(!preflight)await mkdir(dest);else assert.equal(mode,"--repair");
for(const route of ["ordinary","reviewed"])
{
	const root=await mkdtemp(join(tmpdir(),"workshop-exchange-author-"));
	try
	{
		const project=join(root,"project"),out=join(root,"release"),handoff=join(dest,route);
		await prepareStaticWorkerProject(project,"wit-wasi");await extendWitApplication(project);
		if(route==="reviewed")await copyFile(fixture,join(project,"workshop.binding-ir.json"));
		const {sourceTreeSha256: tree}=await inspectLeanProject(project);
		assert.equal(tree,trees[route],route+" author tree");
		if(preflight)
		{console.log(route+" verified original exchange author: "+tree);continue;}
		const {stdout}=await run(process.execPath,[join(candidate,"scripts/lean-bridge.mjs"),"build","--project",project,"--target","wit-wasi","--output",out,"--json","--progress","none",...mode?["--no-cache"]:[]],{timeout: 1200000,maxBuffer: 4<<20});
		await retainPackageSetEvidence(out,handoff);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		const [pkg]=receipt.packages,[a]=pkg.artifacts;
		assert.deepEqual([receipt.source.treeSha256,receipt.packages.length,pkg.artifacts.length,pkg.name,pkg.profile,pkg.runtimeDelivery,pkg.requires],[tree,1,1,"workshop","native-wit-object-task-v1","embedded",[]]);
		rows[route]={tree,archive: a.sha256,receipt: result.receiptSha256};
		if(mode==="--repair")captures[route]=await captureWitObjectBuild({suite: "exchange",route,stdout,project,out,row: rows[route]});
		console.log(route+": "+a.sha256);
	}
	finally
	{
		await rm(root,{recursive: true,force: true});
	}
}
if(preflight)process.exit(0);
if(mode==="--repair")await writeFile(join(dest,"build-captures.json"),canonicalJson(captures),{flag: "wx"});
assert.notEqual(rows.ordinary.archive,rows.reviewed.archive);
assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
await writeFile(join(dest,"author.json"),canonicalJson({candidate: product,profile: "native-wit-object-task-v1",historical: {archive: historical.archive,receipt: historical.receipt,review},rows}),{flag: "wx"});
