/** @file Compile the original public C and C++ ownership programs against each prebuilt SDK. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkOwnerMove} from "./successor-owned-native.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {replayNativeCallbackInstall} from "./repaired-callback-sdk-install.mjs";

const hash=v=>sha256(canonicalJson(v));
// A shared warning in the cold and exercised clients is not sufficient evidence.
// Pin the complete normalized runtime-only allocation report for these SDKs.
const coldBaseline=phase=>[
	"","=".repeat(65),"==PID==ERROR: LeakSanitizer: detected memory leaks",""
	, "Direct leak of 128 byte(s) in 12 object(s) allocated from:"
	, "    #0 ADDRESS in malloc ../../../../src/libsanitizer/asan/asan_malloc_linux.cpp:69"
	, "    #1 ADDRESS in __gmp_default_allocate (<consumer>/"+(phase==="installed"?"installed":"moved")+" sdk/bin/../lib/libleanshared.so+ADDRESS)"
	, "","SUMMARY: AddressSanitizer: 128 byte(s) leaked in 12 allocation(s).",""
].join("\n");
const inputs=(r,i,e)=>{
	const first=r.results.first,move=first.moves[i],s=first.sites[Math.floor(i/2)],host=i%2?"cpp":"c",{route,tree,binding,runtime}=s,full=route.endsWith("-full");
	const c=s.clients[host],set=first.sets[route],archive=set.archives[host],ownership=full?"full":"result-only",count=host==="c"?(full?928:14):(full?197:3);
	assert.deepEqual([e.route,e.host,e.tree,move.route,move.host,move.assertions,move.sanitizer,move.deployment],[route,host,tree,route,host,count,host==="cpp"&&full,hash(e.deployment)]);
	assert.deepEqual([archive.sha256,c.checks,set.receipt,e.manifest.bindingIrSha256,e.manifest.runtimeIdentity,e.manifest.ecosystem],[c.archive,count,s.receipt,binding,runtime,host]);
	const prefix=archive.path.split("/").pop().replace(/\.tar\.gz$/u,"");
	checkOwnerMove(e,{prefix,component: e.component,sanitize: move.sanitizer});
	const selected=Object.fromEntries(Object.entries(e.deployment.stages.installed["ownership-pkg"]).map(([k,p])=>[k,p.sha256]));
	const row={path: route,profile: host,ownership,archive,manifest: hash(e.manifest),receipt: s.receipt,binding,runtime,caller: c.caller,checks: count,libraries: Object.keys(selected).sort(),stdout: sha256("owned-checked-record-"+(full?"":"result-only-")+host+":"+count+"\n")};
	return {row,selected};
};
/**
 * Verify the two stock discovery methods, actual providers, and unchanged sanitizer binary.
 *
 * @param r - Authenticated first and second original package builds and independent source trees.
 * @param entries - One actual downstream install for every delivered SDK.
 */
export function checkOwnerInstalls(r,entries)
{
	assert.equal(entries.length,8);
	for(const [i,e] of entries.entries())
	{
		const {row,selected}=inputs(r,i,e),t=e.trial;checkValueTrial(t,row,"ownership",selected);
		assert.deepEqual(t.buildTree.selected,selected);
		const sanitized=row.profile==="cpp"&&row.ownership==="full";assert.equal(Object.hasOwn(t,"sanitized"),sanitized);
		if(sanitized)
		{
			assert.deepEqual(Object.keys(t.sanitized).sort(),["installed","relocated","reoccupied"]);
			for(const phase of ["installed","relocated","reoccupied"])
			{
				const s=t.sanitized[phase];assert.match(s.binary,/^[0-9a-f]{64}$/u);assert.equal(s.binary,t.sanitized.installed.binary);
				assert.equal(s.cold,"cold\n");assert.equal(s.baseline,coldBaseline(phase),"Unexpected ownership sanitizer baseline: "+phase);
				assert.deepEqual(s.call,t[phase].pkg);
			}
		}
	}
}
/**
 * Reinstall full and result-only C/C++ packages in a consumer without access to the producer.
 *
 * @param r - Authenticated original hosted receipt, not a reconstructed package.
 * @param root - Bounded extracted upload.
 * @param read - Reader for the original caller at the product revision.
 * @param [fixed] - Reproduce the build path inside each private consumer.
 */
export async function reinstallOwnerClients(r,root,read,fixed=false)
{
	const buf=await readFile(join(root,"first/report.json"));assert.equal(sha256(buf),r.results.first.report);
	const {reports}=JSON.parse(buf),entries=[];
	for(const [i,m] of r.results.first.moves.entries())
	{
		const s=r.results.first.sites[Math.floor(i/2)],p=reports[Math.floor(i/2)],host=m.host,route=p.route,seen=p.relocated[host];
		const e={route,host,tree: s.tree,component: p.componentReceipt.library,manifest: seen.manifest,deployment: seen.deployment};
		const {row,selected}=inputs(r,i,e),file="owned-checked-record-"+(row.ownership==="full"?"installed":"result-only")+"."+host;
		const caller=read("tests/fixtures/structured-types/"+file);assert.equal(sha256(caller),row.caller);
		const archive=join(root,"first/evidence",route,"handoff",row.archive.path);
		e.trial=await replayNativeCallbackInstall("ownership",row,archive,caller,selected,null,undefined,fixed);entries.push(e);
		console.log(route+"/"+host+": independently ran "+row.checks+" public assertions through both linkers and after relocation");
	}
	checkOwnerInstalls(r,entries);return entries;
}
