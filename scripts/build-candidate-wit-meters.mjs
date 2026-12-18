/** @file Rebuild the WIT guest-owned record and its companion from independent author inputs. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {appendFile,copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopProduct} from "./lib/wit-object-product.mjs";
import {captureWitObjectBuild,objectTrees} from "./lib/repaired-wit-object-builds.mjs";

const [checkout,output,mode,...extra]=process.argv.slice(2),product=workshopProduct(mode);
assert.ok(checkout && output && !extra.length);
const candidate=await realpath(checkout),dest=resolve(output),run=promisify(execFile);
process.chdir(candidate);
const git=async(...args)=>(await run("git",args,{cwd: candidate})).stdout;
assert.equal((await git("rev-parse","HEAD")).trim(),product);
assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
const load=path=>import(pathToFileURL(join(candidate,path)));
const {prepareWitPeerProject}=await load("tests/helpers/wit-peer-project.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
// Recovered directly from the older archived reviewed package, not generated from this run.
const review=new URL("../tests/fixtures/candidate-wit-meters/public.binding-ir.json",import.meta.url);
const reviewedSha=sha256(await readFile(review));
assert.equal(reviewedSha,"eda8afb87802fbd334660827ebadef9065e48cb9bc651b0663946abbe014cf0e");
const historical=JSON.parse(await git("show",product+":docs/evidence/wit-host-record-20261126/reviewed.json"));
assert.equal(historical.archiveSha256,"04ed46cb02350693cea7c43a136b745d9222c5dc8dfece6ae9f892d6b6d2d508");
const rows={};
const preflight=output==="--preflight",captures={};if(!preflight)await mkdir(dest);else assert.equal(mode,"--repair");
for(const route of ["peer","ordinary","reviewed"])
{
	const root=await mkdtemp(join(tmpdir(),"wit-meter-author-"));
	try
	{
		const project=join(root,"project"),out=join(root,"release"),evidence=join(dest,route);
		const name=route==="peer"?"gauge":"workshop";
		await prepareWitPeerProject(project,name);
		const cfgPath=join(project,"lean-bridge.exports.json");
		const cfg=JSON.parse(await readFile(cfgPath,"utf8"));
		assert.deepEqual(cfg.targets,{"wit-wasi": {name,version: "1.0.0"}});
		assert.equal(cfg.hostImports,"lean-bridge.hosts.json");
		if(route!=="peer")
		{
			const record=await readFile("tests/fixtures/dotnet-host-record/Workshop.lean","utf8");
			await writeFile(join(project,"Meters.lean"),record.replaceAll("LeanBridge.Host.Dotnet","LeanBridge.Host.WitWasi").replaceAll("Gauge","Meters").replace("def choose (","def selectMeter ("));
			await appendFile(join(project,"lakefile.toml"),'\n[[lean_lib]]\nname="Meters"\n');
			cfg.modules.push("Meters");
			if(route==="ordinary")cfg.exports.push(...["createPair","flip","sumRead","selectMeter","duplicateSample"].map(n=>"Meters."+n));
			else
			{
				delete cfg.exports;
				await copyFile(review,join(project,"public.binding-ir.json"));
			}
			await writeFile(cfgPath,canonicalJson(cfg));
		}
		const {sourceTreeSha256}=await inspectLeanProject(project);
		if(mode==="--repair")assert.equal(sourceTreeSha256,objectTrees.meters[route]);
		if(preflight)
		{console.log(route+" verified original meter author: "+sourceTreeSha256);continue;}
		let cli;
		try
		{
			cli=await run(process.execPath,[join(candidate,"scripts/lean-bridge.mjs"),"build","--project",project,"--target","wit-wasi","--output",out,"--json","--progress","none",...mode?["--no-cache"]:[]],{timeout: 1200000,maxBuffer: 4<<20});
		}
		catch(error)
		{
			throw new Error([error.message,error.stdout,error.stderr].join("\n"),{cause: error});
		}
		await retainPackageSetEvidence(out,evidence);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(evidence,"package-set-receipt.json")});
		const [pkg]=receipt.packages;
		assert.equal(receipt.packages.length,1);
		assert.equal(pkg.artifacts.length,1);
		assert.equal(pkg.profile,"native-wit-object-io-v1");
		assert.equal(pkg.name,name);
		assert.equal(receipt.source.treeSha256,sourceTreeSha256);
		rows[route]={tree: sourceTreeSha256,configuration: sha256(await readFile(cfgPath)),receipt: result.receiptSha256,archive: pkg.artifacts[0].sha256};
		if(mode==="--repair")captures[route]=await captureWitObjectBuild({suite: "meters",route,stdout: cli.stdout,project,out,row: rows[route]});
		console.log(route,rows[route].archive);
	}
	finally
	{
		await rm(root,{recursive: true,force: true});
	}
}
if(preflight)process.exit(0);
if(mode==="--repair")await writeFile(join(dest,"build-captures.json"),canonicalJson(captures),{flag: "wx"});
assert.notEqual(rows.ordinary.tree,rows.reviewed.tree);
assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
await writeFile(join(dest,"author.json"),canonicalJson({candidate: product,profile: "native-wit-object-io-v1",historicalReview: {archive: historical.archiveSha256,sha256: reviewedSha},rows}),{flag: "wx"});
