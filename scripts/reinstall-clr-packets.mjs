/** @file Install one NuGet packet suite from authenticated hosted handoffs, without rebuilding the library. */
import assert from "node:assert/strict";
import {access,readFile,realpath,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {nugetPacketKeys} from "./lib/candidate-nuget-packet-cells.mjs";
import {
	clrPacketIds,clrPacketOrigin,clrPacketOriginals,clrPacketVerifier
	, passes,replayClrPacketBuild,suites
} from "./lib/candidate-nuget-packet-replay.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {checkColdPacketPass} from "./lib/repaired-clr-packet-builds.mjs";
import {checkStockClrInstall,clrPacketControls,clrPacketRuntimeImage,clrRepairOrigin,repairedClrPacketCases} from "./lib/stock-clr-packet-installs.mjs";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [mode,checkout,suite,out,...rest]=process.argv.slice(2);
assert.ok(["--control","--repair"].includes(mode)&&out&&suites.includes(suite)&&rest.length===0,
	"Use --control|--repair PRODUCT_CHECKOUT aliases|variants NEW_RECEIPT.json");
await assert.rejects(access(out),{code: "ENOENT"});
const repair=mode==="--repair",product=repair?workshopPackageProduct:corpusCandidate;
const verifier=repair?clrRepairOrigin.verifier:clrPacketVerifier;
const ids=repair?{run: clrRepairOrigin.run,job: clrRepairOrigin.job}:clrPacketIds;
const spec=repair?{
	verifier,workflow: "repaired-clr-packets.yml"
	, tag: "ci/vo1224-repaired-clr-packets/"
	, title: "Rebuild and install repaired NuGet packet fields"
	, groups: clrPacketOrigin.groups,batches: clrPacketOrigin.batches
	, steps: [
		"Check out the verifier","Check out the repaired product"
		, "Check inputs and prepare pinned toolchains"
		, "Install both alias builds on both routes"
		, "Install both variant builds on both routes"
		, ...["alias","variant"].map(k=>"Retain "+k+" packages, compiler captures and installed observations")
	]
	, uploads: Object.fromEntries(suites.map(s=>[s,["repaired-clr-packet-"+s+"-",300]]))
}:clrPacketOrigin;
const baselineBytes=await readFile(new URL("../docs/evidence/candidate-226b7fe8/nuget-packet-fields.json",import.meta.url));
const baseline=sha256(baselineBytes);assert.equal(baseline,"6ea07a6e48b75ab80e39b90e9d882163517e56824548d73a2e66fd20dd40702a");
const control=JSON.parse(baselineBytes);nugetPacketKeys(control);
const prior=control.suites[suite],cwd=await realpath(checkout),load=p=>import(pathToFileURL(join(cwd,p)).href);
const sources=await clrPacketOriginals(cwd,suite,product);
const caller=await readFile(join(cwd,"tests/fixtures",suite==="aliases"?"alias-consumers":"variant-consumers","dotnet.cs"),"utf8");
const command=await realpath(process.env.LEAN_BRIDGE_DOTNET);
const runtimeImage=clrPacketRuntimeImage;
let previous;
if(repair)
{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/nuget-packets-"+suite+"-control.json",import.meta.url));
	assert.equal(sha256(raw),clrPacketControls[suite]);
	previous=JSON.parse(raw);
	assert.deepEqual([previous.mode,previous.product,previous.suite,previous.rows],["--control",corpusCandidate,suite,prior.rows]);
	for(const row of previous.rows)checkStockClrInstall(suite,row,previous.stock[row.path]);
}
const disk=await statfs(tmpdir());assert.ok(disk.bavail*disk.bsize>3*1024**3,"Set TMPDIR to a volume with at least 3 GiB free");
const origin=fetchCandidateTrialOrigin(spec,ids),key=repair?suite:suite+"-first";
const upload=origin.uploads[key],originals={},captures={},stock={};
await withBoundedCandidateArchive(upload,null,spec.uploads[key][1],async root=>{
	const seen=new Set();let rows,installRoot;
	if(repair)
	{
		await assertTrialNames(root,[suite,"comparison.json"]);
		await assertTrialNames(join(root,suite),passes);
	}
	for(const pass of repair?passes:["first"])
	{
		installRoot=repair?join(root,suite,pass):root;
		const v=await replayClrPacketBuild(installRoot,suite,{cold: repair});
		assert.equal(sha256(canonicalJson(v.rows)),origin.builds[suite].packet[passes.indexOf(pass)]);
		if(repair)
		{
			await checkColdPacketPass(installRoot,pass,v.rows,seen);
			captures[pass]=await Promise.all(v.rows.map(r=>readTrialJson(join(installRoot,r.path+"-build.json"))));
		}
		else
		{
			assert.deepEqual(v.rows,prior.rows);assert.deepEqual(v.original,prior.originals[pass]);
		}
		if(rows)assert.deepEqual(rows,v.rows);
		rows=v.rows;originals[pass]=v.original;
	}
	if(repair)
	{
		const comparison=await readTrialJson(join(root,"comparison.json"));
		assert.deepEqual(comparison,{candidate: product,verifier,results: {[suite]: rows},failures: []});
		assert.equal(sha256(canonicalJson(comparison)),origin.comparison[suite]);
	}
	for(const [i,r] of rows.entries())
	{
		const old=prior.rows[i],f=r.facts;
		const semantics=row=>[row.path,row.sourceTree,row.bindingIr,row.facts.caller,row.facts.checks,row.facts.negatives,row.facts.packet.fields,row.facts.packet.launches];
		assert.deepEqual(semantics(r),semantics(old));assert.equal(sha256(caller),f.caller);
		const file=join(installRoot,r.path,"handoff",r.archive.path);
		const c=await runNamedNullNuget({load,file,archive: r.archive.sha256,caller,command,runtimeImage,isolated: true,keepDeployment: true},"packet-"+suite);
		checkStockClrInstall(suite,r,c);
		stock[r.path]=c;console.log(suite,r.path,"installed by name and executed before and after relocation");
	}
	const record={
		scope: "stock-nuget-packet-fields",mode,product,verifier,baseline,suite
		, sources,hosted: origin.hosted,log: origin.log
		, upload: {id: upload.id,bytes: upload.size_in_bytes,digest: upload.digest}
		, comparison: origin.comparison[suite],rows,originals,captures,stock
	};
	if(repair)repairedClrPacketCases(previous,record,new Set());
	await writeFile(out,canonicalJson(record),{flag: "wx"});
});
