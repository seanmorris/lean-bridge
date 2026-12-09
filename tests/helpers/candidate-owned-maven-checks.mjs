/** @file A similarly named field, class or callback in another JVM namespace is not installed evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addOwnedManagedCells} from "../../scripts/lib/candidate-owned-installed-cells.mjs";
import {mavenOwnedCaller,mavenOwnedSignatures} from "../../scripts/lib/candidate-owned-maven-api.mjs";

/**
 * Minimal javap listings expose the same two-field record through distinct resource types.
 *
 * @param profile - Selected facade.
 * @param full - Whether the package exposes callbacks.
 */
function listing(profile,full)
{
	const base="org.leanbridge.owned_checked_records",ns=base+(profile==="java"?"":".kotlin");
	const ctor=ns+".Claim",ref=n=>"L"+n.replaceAll(".","/")+";",c=ref(ctor),cb="TransferWithClaimCallbackArgument1ClosureCallback";
	const ticket=ref(base+(profile==="java"?".Ticket":"._OwnedKotlinTicket")),big="Ljava/math/BigInteger;";
	const member=(text,type)=>"  "+text+";\n    descriptor: "+type+"\n";
	const block=(name,body,signature="final class")=>"public "+signature+" "+ns+"."+name+" {\n"+body+"}\n";
	return block("Claim",member("public final Ticket holder",ticket)+member("public final BigInteger quota",big)
		+member("public "+ctor+"(Ticket, BigInteger)","("+ticket+big+")V")+member("public Ticket holder()","()"+ticket)+member("public BigInteger quota()","()"+big))
		+block("Api",member("public static BigInteger serial(Ticket)","("+ticket+")"+big)+(full?member("public static Claim echoClaim(Claim)","("+c+")"+c)
			+member("public static Claim withClaimCallback(Claim, Callback)","("+c+ref(ns+"."+cb)+")"+c):""))
		+(full?block(cb,member("public abstract Claim invoke(Claim)","("+c+")"+c),"interface"):"");
}

test("JVM callback and payload descriptors belong to the selected compiled facade and API mode",()=>{
	for(const p of ["java","kotlin"])
	{
		const full=listing(p,true),limited=listing(p,false);
		assert.deepEqual(mavenOwnedSignatures(p,true,full).fields,["holder","quota"]);
		assert.equal(mavenOwnedSignatures(p,false,limited).callback,null);
		for(const invalid of [
			full.replace("public final Ticket holder;","public static final Ticket holder;")
			, full.replace("public final BigInteger quota;","public final BigInteger bounded;")
			, full.replace("public Ticket holder();","private Ticket holder();")
			, full.replace("public static Claim withClaimCallback","public Claim withClaimCallback")
			, full.replace("public abstract Claim invoke","public static Claim invoke")
			, full.replace(/(public abstract Claim invoke\(Claim\);\n[ ]{4}descriptor: )\([^)]*\)/u,"$1()")
			, listing(p==="java"?"kotlin":"java",true)
			, limited])assert.throws(()=>mavenOwnedSignatures(p,true,invalid));
		assert.throws(()=>mavenOwnedSignatures(p,false,full));
	}
});

test("the original Maven archives add twenty distinct Java/Kotlin positions and cannot swap installed callers",()=>{
	const load=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const ledger=JSON.parse(load("ledger")),raw=load("owned-maven"),m=new Map();
	assert.equal(addOwnedManagedCells(m,ledger,load,"jvm"),20);
	for(const p of ["java","kotlin"]) for(const route of ["ordinary-source","reviewed-ir"])
	{
		assert.ok(m.has(p+"/resource/"+route+"/field"));assert.ok(m.has(p+"/proof/"+route+"/callback-result"));
		assert.ok(!m.has(p+"/resource/"+route+"/result"));
	}
	for(const mutate of [
		r=>{r.sites.rows[0].clients.java=r.sites.rows[0].clients.kotlin;}
		, r=>{r.hosted.job++;}
		, r=>{r.observations[1].routes[2]=r.observations[1].routes[0];}
		, r=>{r.sites.rows[0].contract.callback=null;}
	])
	{
		const r=JSON.parse(raw);mutate(r);
		const changed=Buffer.from(canonicalJson(r)),pin={...ledger.ownedMaven,receipt: sha256(changed)},none=new Map();
		assert.throws(()=>addOwnedManagedCells(none,{...ledger,ownedMaven: pin},()=>changed,"jvm"));assert.equal(none.size,0);
	}
});

test("relocated JVM observations cannot borrow a sibling facade's source checks",()=>{
	const read=p=>readFileSync(new URL("../../"+p,import.meta.url));
	for(const full of [true,false])
	{
		assert.notEqual(mavenOwnedCaller("java",full,read),mavenOwnedCaller("kotlin",full,read));
		assert.throws(()=>mavenOwnedCaller("java",full,p=>read(p.replace("java.java","kotlin.kt"))));
	}
});
