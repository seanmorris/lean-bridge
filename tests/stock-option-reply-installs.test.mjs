/** @file Verify installed clients of optional reply values. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {originalOptionReplies} from "../scripts/lib/repaired-managed-option-fin.mjs";
import {checkOptionProducer,checkStockOptionReplyInstalls,installedOptionReplyCases,qualifyOptionReplyGroup} from "../scripts/lib/stock-option-reply-installs.mjs";
const pins={dotnet: "53b39ed2bbcb5e46b56d0762cdf879e99f6274c8378e38516d5d30c3e1f85656"
	, jvm: "c64d1fe6160199b17bfceb51b0616942ce0851479af4e62c5c08e60ca5b49346"
	, "php-native": "786c80974ab270b7440352beae284ac6e2a68a191c5829cce5a65b06fcbd4a7d"};
for(const [group,pin] of Object.entries(pins))test(group+" rejects incomplete installations and incorrect callback recovery",async()=>{
	const old=await originalOptionReplies();checkOptionProducer(old,old);
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/managed-option-fin-"+group+"-install-control.json",import.meta.url));
	assert.equal(sha256(raw),pin);const r=JSON.parse(raw),check=v=>checkStockOptionReplyInstalls(old,v,group),ids=check(r);
	assert.equal(new Set(ids).size,group==="jvm"?4:2);assert.ok(ids.every(s=>s.endsWith("/callback-result")));
	const edits=[v=>v.rows.pop(),v=>v.rows[0].results.pop(),v=>v.rows[0].results[1].caller=v.rows[0].results[0].caller,v=>v.rows[0].receipt=v.rows.at(-1).receipt,v=>v.hosted.run++];
	if(group==="dotnet")edits.push(v=>v.rows[0].results[0].trace.resolved.compile="lib/net8.0/Other.dll",
		v=>v.rows[0].results[1].trace.relocated="none",v=>delete v.rows[0].results[0].trace.native["runtimes/linux-x64/native/libfinreplies.so"]);
	if(group==="jvm")edits.push(v=>v.rows[0].results[0].trace.resolution.paths.reverse(),
		v=>v.rows[1].results[1].trace.relocated="none",v=>v.rows[3].host="java");
	if(group==="php-native")edits.push(v=>delete v.rows[0].results[1].trace.observations.installed.strict,
		v=>v.rows[0].results[1].trace.observations.relocated.weak.stdout="none",
		v=>v.rows[0].results[0].trace.observations.installed.weak.component=old.records["ordinary-source"].first.packages["php-native"].libs["native/linux-x64/libfinreplies.so"].sha256);
	for(const edit of edits)
{const bad=structuredClone(r);edit(bad);assert.throws(()=>check(bad));}
});
test("only the repaired producer and all four installed package clients qualify, once per route",async()=>{
	const bytes=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url)),read=async f=>JSON.parse(await bytes("managed-option-fin-"+f+".json"));
	const ids=await installedOptionReplyCases(bytes,new Set());assert.equal(ids.length,8);
	for(const h of ["java","kotlin","dotnet","php-native"])for(const r of ["ordinary-source","reviewed-ir"])assert.ok(ids.includes(h+"/fin/"+r+"/callback-result"));
	await assert.rejects(installedOptionReplyCases(bytes,new Set([ids.at(-1)])),/already credited/u);
	const old=await originalOptionReplies(),p=await read("producer"),control=await read("dotnet-install-control"),repaired=await read("dotnet-installs");
	assert.throws(()=>qualifyOptionReplyGroup(old,control,old,control,"dotnet",new Set()));
	assert.throws(()=>qualifyOptionReplyGroup(old,control,p,control,"dotnet",new Set()));
	const other=structuredClone(repaired);other.rows[0].results.forEach(v=>v.trace.resolved.archiveSha512=other.rows[1].results[0].trace.resolved.archiveSha512);
	assert.throws(()=>qualifyOptionReplyGroup(old,control,p,other,"dotnet",new Set()));
	const dup=structuredClone(p);dup.records["ordinary-source"].second.trial=dup.records["ordinary-source"].first.trial;
	assert.throws(()=>checkOptionProducer(old,dup));
});
