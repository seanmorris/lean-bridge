/** @file Tie concrete C, C++ and Perl calls, signatures and layouts to their own retained archives. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {ownedClaimContract,ownedRecordSites,ownedModuleSource} from "./candidate-owned-record-model.mjs";
import {exchangeBindingHash} from "./candidate-exchange-placements.mjs";
import {checkOwnedNativeC,checkOwnedNativeCpp,checkOwnedPerlRecords} from "./candidate-owned-native-perl-api.mjs";
import {perlAbis,checkNativePerlCandidateReport} from "./native-perl-candidate.mjs";

const callers={
	c: ["078331d85c63142a5ef5bd465ee868b997a343e22609261d805c5963797f91f7","d63e0f4fc99b804abcdf53582f29bd66cbbc81a737d57896b370bc78d1b9340f"]
	, cpp: ["374b91f33527c46fd5ea435e517d66b9056cc1842dd7591defb48c99e272a763","c97173d1b8c82cc061b67c50c242a9c8bab4dac302f480833a53ff5b8dd7ba03"]
	, perl: ["b87c34624102dd6ff08a282fd9be4b0bac1eeb22682ac74af7f78741048645c9","ae9402cc4d05ba4809c3605490d11216310d5bd31c6030f1a27485dd20d39c7d"]
};
const one=arr=>{assert.equal(arr.length,1);return arr[0];};
/**
 * Identify the reviewed installed client, independent of the producer's reported hash.
 *
 * @param host - Public C, C++ or Perl API.
 * @param full - Full rather than result-only API.
 */
export function nativePerlCallerHash(host,full)
{
	assert.ok(Object.hasOwn(callers,host));return callers[host][full?0:1];
}
/**
 * Read regular members in one gzip traversal, without extracting paths or native binaries to disk.
 *
 * @param file - Verified release archive.
 * @param prefix - Expected top-level distribution directory.
 * @param names - Exact member allowlist.
 */
function members(file,prefix,names)
{
	const selected=names.map(n=>prefix+"/"+n);
	const args=["-xzf",file,'--to-command=printf "%s\\t%s\\n" "$TAR_SIZE" "$TAR_FILENAME"; cat',"--",...selected];
	const buf=execFileSync("tar",args,{maxBuffer: 16<<20,timeout: 120_000}),out=new Map();
	let offset=0;
	while(offset<buf.length)
	{
		const end=buf.indexOf(10,offset);assert.ok(end>offset && end-offset<=512);
		const [len,name,...other]=buf.toString("utf8",offset,end).split("\t");
		assert.ok(!other.length && selected.includes(name) && !out.has(name.slice(prefix.length+1)));
		assert.match(len,/^[1-9]\d*$/u);const size=Number(len);assert.ok(size<=8<<20 && end+1+size<=buf.length);
		out.set(name.slice(prefix.length+1),buf.subarray(end+1,end+1+size));offset=end+1+size;
	}
	assert.deepEqual([...out.keys()].sort(),[...names].sort());return out;
}
/**
 * Locate the checked input and the proved output of the nested Window field.
 *
 * @param model - Packaged compiled component model.
 */
function nestedWindow(model)
{
	const fn=one(model.exports.filter(v=>v.name==="OwnedCheckedRecords.echoBooking"));
	for(const [i,g] of [fn.parameters[0].type,fn.result].entries())
	{
		const booking=one(g.types.filter(v=>v.name==="OwnedCheckedRecords.Booking"));
		const f=one(booking.fields.filter(v=>v.name==="window"));
		if(i===0) assert.deepEqual([f.type.kind,f.type.base.name,f.type.predicate],["refinement","OwnedCheckedRecords.Window",{kind: "checked-record",constructor: "OwnedCheckedRecords.mkWindow"}]);
		else assert.deepEqual([f.type.kind,f.type.name],["reference","OwnedCheckedRecords.Window"]);
	}
	return "Booking.window";
}
/**
 * Match the compiler's or interpreter's caller to an independently pinned source file.
 *
 * @param host - C, C++ or Perl.
 * @param full - Full authoring mode.
 * @param read - Reader at the immutable source revision.
 */
function caller(host,full,read)
{
	const ext=host==="perl"?"pl":host,name=(full?"installed":"result-only")+"."+ext;
	const raw=read("tests/fixtures/structured-types/owned-checked-record-"+name),digest=sha256(raw);
	assert.equal(digest,nativePerlCallerHash(host,full));return digest;
}
/**
 * Check source-free and relocated runs without sharing counts across languages or Perl ABIs.
 *
 * @param host - Installed consumer language.
 * @param e - Source-verified original producer observation.
 * @param full - Full authoring mode.
 * @param digest - Known public caller digest.
 */
function installed(host,e,full,digest)
{
	if(host!=="perl")
	{
		const count=host==="c"?(full?928:14):(full?197:3),obs=e.observed[host],rel=e.relocated[host];
		assert.deepEqual([obs.checks,obs.consumerSha256,obs.compilerFreePath,obs.offlineInstall],[count,digest,true,true]);
		assert.equal(rel.sourceSha256,digest);assert.equal(rel.manifest.bindingIrSha256,e.bindingIrSha256);
		assert.equal(rel.stdout,"owned-checked-record-"+(full?"":"result-only-")+host+":"+count+"\n");
		if(host==="cpp" && full) assert.deepEqual([rel.sanitizer.coldStdout,rel.sanitizer.stdout],["cold\n",rel.stdout]);
		return {caller: digest,checks: count};
	}
	assert.equal(e.consumerSha256,digest);const matrix={};
	for(const item of e.observations)
	{
		const matches=item.perl.match(/\/\.toolchains\/perl\/([^/]+)\/bin\/perl$/u);assert.ok(matches);
		const abi=matches[1];assert.ok(perlAbis.includes(abi));assert.ok(["prebuilt-only","build-xs"].includes(item.mode));
		const key=abi+"/"+item.mode;assert.ok(!Object.hasOwn(matrix,key));const o=item.observed;
		if(full) assert.deepEqual([o.checks,o.callback_calls,o.callback_recovered,o.closure_reused,o.borrowed_rejection_preserved,o.transfer_rejection_preserved,o.successful_transfer_consumed],[202,2,true,true,true,true,true]);
		else assert.deepEqual(o,{checks: 9,result_only: true});
		matrix[key]=o.checks;
	}
	assert.equal(Object.keys(matrix).length,8);return {caller: digest,matrix};
}
/**
 * Pair each prebuilt ABI with the exact ELF exercised, distinguishing its XS-only fallback.
 *
 * @param manifest - CPAN package manifest read from the original tarball.
 * @param file - Verified archive path.
 * @param prefix - Original distribution directory.
 * @param e - Producer report with cold and warm asset checks.
 * @param files - Other selected members from the same archive.
 * @param pr - Runtime and binding identities from the package set.
 * @param full - Full authoring mode.
 */
function checkPerlXs(manifest,file,prefix,e,files,pr,full)
{
	const ns="LeanBridge::OwnedCheckedRecords",library="OwnedCheckedRecords.so";
	assert.deepEqual([manifest.module,manifest.distribution,manifest.xs,manifest.nativeRuntimeIdentity],[ns,"LeanBridge-OwnedCheckedRecords","Component.xs",pr.runtimeIdentity]);
	for(const [path,raw] of files) if(path!=="lean-bridge-package.json") assert.equal(sha256(raw),manifest.files[path],path);
	const xs=files.get("Component.xs").toString().split("\nMODULE = "+ns+" PACKAGE = "+ns+"\n");
	assert.equal(xs.length,2);
	const body=xs[1].split("\nMODULE = ")[0];
	for(const name of ["new_ticket","serial","claim_for",...full?["with_claim_callback","echo_booking","echo_claim","echo_grant"]:[]])
		assert.equal(body.split("\n").filter(l=>l===name+"(...)").length,1,name);
	if(!full) assert.ok(!body.includes("\nwith_claim_callback(...)") && !body.includes("\necho_claim(...)"));
	assert.equal(manifest.prebuilt.length,4);
	const lookup={};
	for(const v of manifest.prebuilt)
	{
		assert.deepEqual([v.abi.api_revision,v.abi.ptrsize,v.abi.useithreads],["5","8",v.abi.useithreads==="define"?"define":""]);
		assert.equal(v.abiKey,sha256(JSON.stringify(JSON.parse(canonicalJson(v.abi)))));
		const flavor=v.abi.useithreads==="define"?"threaded":"unthreaded";
		const id=one(perlAbis.filter(k=>k.startsWith("5."+v.abi.api_version+".") && k.endsWith("-"+flavor)));
		assert.ok(!Object.hasOwn(lookup,id));assert.equal(v.path,"prebuilt/"+v.abiKey+"/"+library);
		lookup[id]={path: v.path,abi: v.abiKey};
	}
	assert.deepEqual(Object.keys(lookup).sort(),[...perlAbis].sort());
	const elf=members(file,prefix,Object.values(lookup).map(v=>v.path));
	for(const [id,v] of Object.entries(lookup))
	{
		const bytes=elf.get(v.path);assert.deepEqual([...bytes.subarray(0,6)],[127,69,76,70,2,1]);v.elf=sha256(bytes);
		assert.equal(v.elf,manifest.files[v.path]);
		for(const mode of ["prebuilt-only","build-xs"])
		{
			const row=one(e.observations.filter(o=>o.perl.endsWith("/"+id+"/bin/perl") && o.mode===mode));
			assert.equal(row.runtimeOnlyRuns,2);
			const assets=row.assets.observations.filter(a=>a.asset===library);
			assert.deepEqual(assets.map(a=>a.mode),["cold","warm"]);
			const installed=assets[0].originalSha256;assert.match(installed,/^[a-f0-9]{64}$/u);
			assert.equal(assets[1].originalSha256,installed);
			if(mode==="prebuilt-only") assert.equal(installed,v.elf);
			// A genuine deterministic XS rebuild could also yield identical bytes.
			else v.fallback=installed;
		}
	}
	return {xs: sha256(files.get("Component.xs")),images: lookup};
}
/**
 * Project the actual public surface and the separately compiled clients out of a verified first-attempt build.
 *
 * @param profile - Native or Perl producer.
 * @param root - Extracted lane packaging directory.
 * @param acceptance - Authenticated installed acceptance.
 * @param read - Read source from the producer revision.
 */
export async function nativePerlSites(profile,root,acceptance,read)
{
	const p=acceptance.producer;
	assert.deepEqual([p.producerCommit,p.lane,acceptance.scope],[acceptance.candidate,profile,profile+"-owned-checked-records"]);
	return inspectOwnedSites(profile,root,acceptance.candidate,p.reportSha256,p.routes,read);
}

/**
 * Inspect a public ownership report and the actual shipped headers, callers and packages.
 *
 * @param profile - Native or Perl.
 * @param root - Build's own report and receipt directory.
 * @param candidate - Immutable product commit.
 * @param reportSha - Digest authenticated by the producer.
 * @param routes - Expected receipt hashes, authoring modes and execution counts.
 * @param read - Reader of immutable source files.
 * @param blobs - Verified archive root, which can be shared for two byte-identical releases.
 */
export async function inspectOwnedSites(profile,root,candidate,reportSha,routes,read,blobs=root)
{
	assert.ok(["native","perl"].includes(profile));const perl=profile==="perl",rows=[];
	const raw=await readFile(join(root,"report.json")),report=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(report));assert.equal(sha256(raw),reportSha);
	checkNativePerlCandidateReport(profile,report,routes);
	const lean=read("tests/fixtures/onboarding/owned-checked-records/OwnedCheckedRecords.lean");assert.equal(sha256(lean),ownedModuleSource);
	for(const [i,e] of report.reports.entries())
	{
		const row=routes[i],route=row.route,full=route.endsWith("-full"),base=join(root,"evidence",route,"handoff"),archives=join(blobs,"evidence",route,"handoff");
		const receiptRaw=await readFile(join(base,"package-set-receipt.json")),receipt=JSON.parse(receiptRaw);
		assert.equal(sha256(receiptRaw),row.receiptSha256);assert.deepEqual(receipt,e.packageSetReceipt);
		for(const flag of ["sourceUnchanged","sourceFreeInstallation","relocatedInstallation","deterministicReassembly"]) assert.equal(e[flag],true,flag);
		for(const flag of ["earlyAndLateRejection","unchangedRejectedInputs","callbackRecovery"]) assert.equal(e[flag],full,flag);
		assert.equal(receipt.profiles.length,1);const [pr]=receipt.profiles;assert.equal(pr.id,"native-library-v1");
		assert.equal(e.bindingIrSha256,pr.bindingIrSha256);const component=e.componentReceipt;
		assert.equal(component.runtimeIdentity,pr.runtimeIdentity);
		const hosts=perl?["perl"]:["c","cpp"],clients={};let shared;
		for(const host of hosts)
		{
			const target=perl?"cpan":host,pkg=one(receipt.packages.filter(a=>a.target===target && a.role==="component"));
			assert.deepEqual([pkg.profile,pkg.runtimeIdentity,pkg.ecosystem],[pr.id,pr.runtimeIdentity,target]);
			const a=one(pkg.artifacts),slug=full?"owned-checked-records":"owned-checked-records-result-only";
			const prefix=perl?"LeanBridge-OwnedCheckedRecords-1.000":slug+"-1.0.0-"+host;
			assert.equal(a.path,"archives/"+prefix+".tar.gz");
			const h=(perl?"owned/":"")+"include/owned_checked_records",componentPath=perl?"":"share/lean-bridge/component/";
			const cname=h+".h",modelPath=componentPath+"model.json",pm="lib/LeanBridge/OwnedCheckedRecords.pm",irPath=componentPath+"binding-ir.json";
			const paths=[cname,modelPath,irPath,"lean-bridge-package.json",...perl?[pm,"Component.xs"]:[]];
			if(host==="cpp") paths.push(h+".hpp",h+"-conversions.hpp",h+"-values.hpp");
			const files=members(join(archives,a.path),prefix,paths),modelRaw=files.get(modelPath),m=JSON.parse(modelRaw);
			assert.equal(sha256(modelRaw),component.modelSha256);assert.equal(m.bindingIrSha256,e.bindingIrSha256);
			assert.equal(exchangeBindingHash(m.bindingIr),m.bindingIrSha256);assert.deepEqual(JSON.parse(files.get(irPath)),m.bindingIr);
			assert.equal(m.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256);assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),route.startsWith("reviewed-"));
			const contract=ownedClaimContract(m,lean,full,"native"),sites=ownedRecordSites(m,full);
			if(full) sites.checkedField=nestedWindow(m);
			const structural={model: component.modelSha256,binding: m.bindingIrSha256,sites,contract};
			if(shared) assert.deepEqual(structural,shared);else shared=structural;
			const api=checkOwnedNativeC(files.get(cname),full),result=installed(host,e,full,caller(host,full,read));
			const client={...result,archive: a.sha256,api};
			if(host==="cpp") client.cpp=checkOwnedNativeCpp({api: files.get(h+".hpp"),conversions: files.get(h+"-conversions.hpp"),values: files.get(h+"-values.hpp")},full);
			const manifest=JSON.parse(files.get("lean-bridge-package.json"));
			if(perl)
			{
				client.perl=checkOwnedPerlRecords(files.get(pm),full);
				client.xs=checkPerlXs(manifest,join(archives,a.path),prefix,e,files,pr,full);
			}
			else assert.deepEqual(manifest,e.relocated[host].manifest);
			clients[host]=client;
		}
		rows.push({route,receipt: row.receiptSha256,source: ownedModuleSource,tree: receipt.source.treeSha256,runtime: pr.runtimeIdentity,...shared,clients});
	}
	assert.equal(new Set(rows.map(r=>r.tree)).size,4);assert.equal(new Set(rows.map(r=>r.receipt)).size,4);
	assert.equal(new Set(rows.map(r=>r.runtime)).size,1);
	return {scope: "installed-owned-native-perl-sites",schemaVersion: 1,profile,candidate,report: reportSha,rows};
}
