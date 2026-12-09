/** @file Check the Java and Kotlin bytecode separately; they ship different Claim and Ticket types. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {sha256} from "../../src/capsule/node.mjs";

const base="org.leanbridge.owned_checked_records",cb="TransferWithClaimCallbackArgument1ClosureCallback";
export const mavenOwnedCallers={
	java: ["e1166b8845d6d9f3218b669002875aef4b89d44a26849faa9938ada31c6399d3","e6c60a630d3b1f8a34af86278c6ce33d90bb0d542c3e0f18291baa77987d15f5"]
	, kotlin: ["5bf43b83c92beecc356d2e14c872a2f9ab64bb1881d74fa94003055749f73d63","a8d9668b5c41009adfe3660b12da37f064f714b4a2f4e6ccdde77f95b860e296"]};

/**
 * Bind both positive and rejected callback replies to the caller digest in the original host report.
 *
 * @param profile - Java or Kotlin.
 * @param full - Whether the route exposes callbacks.
 * @param read - Read source at the package revision.
 */
export function mavenOwnedCaller(profile,full,read)
{
	assert.ok(Object.hasOwn(mavenOwnedCallers,profile));
	const java=profile==="java",name=(full?"":"result-only-")+(java?"java.java":"kotlin.kt");
	const bytes=read("tests/fixtures/structured-types/owned-checked-record-"+name),source=sha256(bytes);
	assert.equal(source,mavenOwnedCallers[profile][full?0:1]);
	const witness=full?(java?[
		"serialIs(echoed.holder(), 41"
		, "check(incoming.quota().equals(n(7))"
		, "return claim(incoming.holder(), 10)"
		, "calls[0] == 1 && output.quota().equals(n(10))"
		, "incoming -> claim(ticket, 99)"
		, "post-transfer failure recovers"]
		:["Api.serial(echoed.holder) == n(41)","check(incoming.quota == n(7)","claim(incoming.holder, 10)","calls == 1 && output.quota == n(10)","{ claim(ticket, 99) }","post-transfer failure recovers"])
		:(java?["claim.value().quota().equals(BigInteger.ZERO)","serial(claim.value().holder()).equals(BigInteger.valueOf(17))"]
			:["claim.value().quota == BigInteger.ZERO","Api.serial(claim.value().holder) == BigInteger.valueOf(17)"]);
	for(const token of witness)assert.ok(bytes.includes(token),token);
	return source;
}

/**
 * Match the compiled Claim constructor, stored fields and callback descriptor for one public facade.
 *
 * @param profile - Java or Kotlin.
 * @param full - Whether callback methods are public.
 * @param listing - Private and public descriptors from javap on the selected JAR.
 */
export function mavenOwnedSignatures(profile,full,listing)
{
	assert.ok(Object.hasOwn(mavenOwnedCallers,profile));
	const java=profile==="java",pkg=java?base:base+".kotlin";
	const ref=id=>"L"+id.replaceAll(".","/")+";",ticket=ref(base+(java?".Ticket":"._OwnedKotlinTicket")),nat="Ljava/math/BigInteger;";
	const claim=ref(pkg+".Claim"),callback=ref(pkg+"."+cb);
	const blocks=[...listing.matchAll(/^public (final class|interface) ([\w.$]+)[^{]* \{\n([\s\S]*?)^\}/gmu)];
	assert.deepEqual(blocks.map(m=>[m[1],m[2]]),["Claim","Api",...(full?[cb]:[])].map(n=>[n===cb?"interface":"final class",pkg+"."+n]));
	const members=i=>[...blocks[i][3].matchAll(/^[ ]{2}([^\n]+);\n[ ]{4}descriptor: (\S+)$/gmu)].map(m=>({text: m[1],type: m[2]}));
	const declared=members(0);
	const fields=declared.filter(m=>!m.type.startsWith("(") && !m.text.split(" ").includes("static"));
	assert.deepEqual(fields.map(m=>[m.text.split(" ").at(-1),m.type]).sort(),[["holder",ticket],["quota",nat]]);
	const method=(rows,name)=>rows.filter(m=>m.type.startsWith("(") && m.text.startsWith("public ") && m.text.split("(")[0].endsWith(" "+name));
	const typed=(rows,name,expected,modifier=null)=>{
		const matches=method(rows,name);assert.deepEqual(matches.map(m=>m.type),expected);
		for(const m of matches)
		{
			if(modifier)assert.ok(m.text.split(" ").includes(modifier),name);
			assert.equal(m.text.split(" ").includes("static"),modifier==="static",name);
		}
	};
	typed(declared,pkg+".Claim",["("+ticket+nat+")V"]);
	typed(declared,"holder",["()"+ticket]);typed(declared,"quota",["()"+nat]);
	const api=members(1);typed(api,"echoClaim",full?["("+claim+")"+claim]:[],"static");
	typed(api,"withClaimCallback",full?["("+claim+callback+")"+claim]:[],"static");
	typed(api,"serial",["("+ticket+")"+nat],"static");
	if(full)typed(members(2),"invoke",["("+claim+")"+claim],"abstract");
	return {ticket,claim,fields: ["holder","quota"],callback: full?callback:null};
}

/**
 * Disassemble only the actual class files named by the Maven package.
 *
 * @param jar - Authenticated installed archive.
 * @param profile - Public Java or Kotlin facade.
 * @param full - Whether the archive exposes the full API.
 */
export function readMavenOwnedApi(jar,profile,full)
{
	assert.ok(Object.hasOwn(mavenOwnedCallers,profile));
	const pkg=base+(profile==="java"?"":".kotlin");
	const names=["Claim","Api",...(full?[cb]:[])].map(n=>pkg+"."+n);
	const classes=Object.fromEntries(names.map(n=>[n,sha256(execFileSync("unzip",["-p",jar,n.replaceAll(".","/")+".class"]))]));
	const listing=execFileSync("javap",["-J-XX:ActiveProcessorCount=1","-private","-s","-classpath",jar,...names],{encoding: "utf8"});
	return {classes,...mavenOwnedSignatures(profile,full,listing)};
}
