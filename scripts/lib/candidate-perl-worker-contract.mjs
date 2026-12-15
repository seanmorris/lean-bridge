/** @file Frozen Perl caller assertions and independently compiled primary/peer host-worker packages. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
const hash=x=>sha256(canonicalJson(x));
/**
 * Decode the worker installer source from its original bytes.
 *
 * @param bytes - Original archive or receipt bytes.
 */
export function workerInstallerText(bytes)
{
	assert.equal(sha256(bytes),"f918100b124156391555ee3d1011fc1ff5c6550b250039255845ef29bde0cf3c");
	const text=bytes.toString("utf8");assert.deepEqual(Buffer.from(text),bytes);return text;
}
export const workerPerlFiles=["public.pl","installed-pair.pl","error-policy.pl"];
/**
 * Read the CPAN worker project and client identities.
 *
 * @param get - Read the named input from the candidate.
 */
export function perlWorkerInputs(get)
{
	const clients=Object.fromEntries(workerPerlFiles.map(f=>[f,get("tests/fixtures/perl-host-workers/"+f)]));
	const required={
		"public.pl": ["refaddr($arg)==refaddr($box)","refaddr($got)==refaddr($copy)","refaddr($declared->payload)!=refaddr($box)","wrong declared step failure","no exhaustion","late callback after close"]
		, "installed-pair.pl": ["expected pending work in both components","peer close invalidated or completed the wrong Future","consumer did not use the relocated package"]
		, "error-policy.pl": ["wrong mismatch diagnostic","before","liveIdentities"]
	};
	for(const [file,terms] of Object.entries(required))for(const term of terms)assert.ok(clients[file].toString().includes(term),file+": "+term);
	const inputs=Object.fromEntries([
		...workerPerlFiles.map(f=>"tests/fixtures/perl-host-workers/"+f)
		, "tests/fixtures/perl-host-workers/Jobs.lean"

		, "tests/helpers/perl-worker-project.mjs"
		, "tests/helpers/native-host-import-check.mjs"
		, "src/release/cpan-install.mjs"
		, "src/release/cpan-install-trace.mjs"
		, "src/release/perl-host-payload.mjs"
		, "src/backends/perl/Build.pm"].map(f=>[f,sha256(get(f))]));
	return {clients,inputs};
}
/**
 * Check public results from the installed worker.
 *
 * @param x - Observed downstream execution record.
 */
export function checkPerlWorkerOutput(x)
{
	assert.equal(x.public,"Generated Perl Future and Cursor APIs preserved objects and failures, demand, reentry and scoped cancellation\n");
	assert.deepEqual(x.orders.map(v=>v.order),[["Workshop","Peer"],["Peer","Workshop"]]);
	for(const {order,pair,policy} of x.orders)
	{
		assert.equal(pair,"Independent Perl worker objects, reentry, load order and sibling shutdown passed\n");
		assert.deepEqual(policy,{outer: order[0],worker: order[1],before: 23,after: 42,destructions: 1,nativeFailureId: 1,injectedFailureId: 2,caught: 1,reads: 1,workerCalls: 1,liveIdentities: 0});
	}
}
/**
 * Identify the worker and peer operations selected by Lean.
 *
 * @param ir - Public binding IR for this author route.
 * @param e - Lean elaboration evidence for the selected worker.
 * @param peer - Independent peer package or project selection.
 */
export function perlWorkerSites(ir,e,peer)
{
	const ns=peer?"PeerJobs":"Jobs",box={kind: "named",id: "host:meter.Box"},cb={kind: "named",id: "bridge:Retained_host3_Box_to_host3_Box"};
	const select=(xs,id)=>{const ys=xs.filter(x=>x.id===id);assert.equal(ys.length,1,id);return ys[0];};
	const host=select(ir.types,box.id),callable=select(ir.types,cb.id);
	assert.deepEqual([host.kind,host.representation,host.host.targets],["resource","identity",["perl"]]);
	assert.deepEqual([callable.kind,callable.callable.parameters.map(p=>p.type),callable.callable.result.type],["callback",[box],box]);
	const cbSpec=callable.callable;
	assert.deepEqual([callable.representation,callable.source.extensions["lean-bridge.dev/callback-scheduler"],cbSpec.invocation,cbSpec.reentry,cbSpec.selfDisposal],["identity","owner-event-loop","many","same-agent","defer"]);
	const leased=p=>assert.deepEqual([p.ownership,p.lifetime],["lease",{scope: "explicit",anchor: null}]);
	leased(cbSpec.parameters[0]);leased(cbSpec.result);
	const sites={};
	for(const [key,mode,effect] of [["Workshop.read","value","IO"],[ns+".relay","promise","BaseIO"],[ns+".refuse","promise","EIO"],[ns+".outcome","promise","pure"],[ns+".boxes","async-iterator","BaseIO"],[ns+".ioBoxes","async-iterator","BaseIO"]])
	{
		const d=select(ir.declarations,"lean:"+key);assert.deepEqual([d.source.declaration,d.source.producer,d.resultMode,d.source.extensions["lean-lang.org/effect"]],[key,"lean",mode,effect]);
		if(key===ns+".relay")
		{assert.deepEqual(d.parameters.map(v=>v.type),[box,cb]);assert.deepEqual(d.result.type,box);d.parameters.forEach(leased);leased(d.result);}
		if(key===ns+".refuse")
		{assert.deepEqual(d.failure.errors,["error:EIO."+key]);assert.deepEqual(select(ir.errors,d.failure.errors[0]).payload,box);}
		if(key===ns+".outcome")assert.equal(d.failure.mode,"none");
		const site=sites[key]={mode,effect,errors: d.failure.errors};
		if(mode==="async-iterator")
		{
			const io=key.endsWith(".ioBoxes"),p={open: key,next: ns+(io?".ioNext":".next"),close: ns+(io?".ioClose":".close")};
			assert.deepEqual(d.source.extensions["lean-bridge.dev/pull-protocol"],p);assert.ok(e.selection.asyncIterators.some(x=>x.open===p.open&&x.next===p.next&&x.close===p.close));
			if(!io)assert.deepEqual(select(ir.errors,d.failure.errors[0]).payload,box);site.protocol=p;
		}
	}
	return sites;
}
/**
 * Inspect a published Perl worker package.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param load - Load a helper from the immutable product checkout.
 * @param get - Read the named input from the candidate.
 */
export async function inspectPerlWorkerPackage(dir,route,load,get)
{
	assert.ok(["ordinary","peer","reviewed"].includes(route));const peer=route==="peer",mod="LeanBridge::"+(peer?"Peer":"Workshop");
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{verifyPerlHostFiles}=await load("src/release/perl-host-payload.mjs");
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	assert.deepEqual(result.profiles,["native-perl-task-v1"]);assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["component","runtime"]);
	const ir=await readFile(join(dir,"binding-ir.json")),ev=await readFile(join(dir,"host-export-evidence.json")),e=JSON.parse(ev);
	assert.equal(e.selection.perlTaskObjects,true);assert.equal(e.sourceTreeSha256,receipt.source.treeSha256);assert.equal(e.reviewedSourceSha256,route==="reviewed"?sha256(ir):null);
	const packs={},manifests={};let ledger,loader;
	for(const role of ["runtime","component"])
	{
		const pkg=receipt.packages.find(p=>p.role===role);
		assert.equal(pkg.target,"cpan");assert.equal(pkg.name,role==="runtime"?"LeanBridge-Runtime":mod.replaceAll("::","-"));
		if(role==="component")assert.deepEqual(pkg.requires,[{ecosystem: "cpan",name: "LeanBridge-Runtime",version: packs.runtime.version}]);else assert.deepEqual(pkg.requires,[]);
		const {manifest: m,archive}=await verifiedPerlDistribution(dir,pkg,mod,async(files,m)=>{
			if(role!=="component")return;
			assert.deepEqual(files.get("binding-ir.json"),ir);assert.deepEqual(files.get("elaboration.json"),ev);
			await verifyPerlHostFiles(m,files,workerInstallerText(get("src/backends/perl/Build.pm")));
			loader=files.get("lib/"+mod.replaceAll("::","/")+".pm");assert.ok(Buffer.isBuffer(loader));
			assert.equal(m.hostImports.profile,"native-perl-task-v1");ledger=m.hostImports.resourceLedger;assert.ok(ledger);
		});
		manifests[role]=m;packs[role]={archive,artifact: pkg.artifacts[0],name: pkg.name,version: pkg.version,module: m.module,runtime: m.runtimeIdentity,native: pkg.runtimeIdentity,manifest: hash(m),files: hash(m.files),variants: m.prebuilt.map(v=>({abi: v.abi,sha256: m.files[v.path]}))};
	}
	assert.equal(packs.component.runtime,packs.runtime.runtime);assert.equal(packs.component.native,packs.runtime.native);
	return {fact: {receipt: result.receiptSha256,review: sha256(ir),elaboration: sha256(ev),tree: receipt.source.treeSha256,packs,ledger,sites: perlWorkerSites(JSON.parse(ir),e,peer)},manifests,loader};
}
