/** @file Host identity, relocation and cross-language results for the managed direct-Fin driver. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkManagedFinResults,managedFinObserved,managedFinHosts} from "../scripts/lib/candidate-managed-direct-fin.mjs";
import {portableFinOutput} from "../scripts/lib/candidate-direct-fin-portable.mjs";
import {checkFinClr,managedFinJvmSurface} from "../scripts/lib/candidate-managed-direct-fin-trial.mjs";
test("each managed client must agree on Fin values after relocation and pass its own complete suite",()=>{
	for(const [profile,p] of Object.entries(managedFinHosts))
	{
		const stdout=profile+"-fin-ok:"+p.checks+"\n",out=[[stdout,stdout],[portableFinOutput,portableFinOutput]];
		assert.equal(checkManagedFinResults(profile,out),p.checks);
		const client={archive: "a".repeat(64),checks: p.checks,observations: out.map(([original,relocated],i)=>({id: i?"boundary":"original",source: i?p.boundary:p.source,original,relocated}))};
		assert.deepEqual(managedFinObserved(profile,client),{archive: client.archive,checks: p.checks,outputs: out});
		for(const edit of [c=>{c.observations[1].relocated=c.observations[1].relocated.replace("slot:14","slot:13");},c=>{c.observations[0].source=p.boundary;},c=>{c.checks--;},c=>{c.observations.reverse();}])
		{const changed=structuredClone(client);edit(changed);assert.throws(()=>managedFinObserved(profile,changed));}
	}
});
test("the installed Java and Kotlin class descriptors must expose all seven exact signatures",()=>{
	const nat="Ljava/math/BigInteger;",str="Ljava/lang/String;",expected={impossible: 1,label: 3,mirror: 1,only: 1,succHuge: 1,twice: 1,wrap: 1};
	for(const ns of ["org.leanbridge.native_fin","org.leanbridge.native_fin.kotlin"])
	{
		const facade=ns+".Api",rows=Object.entries(expected).map(([name,n])=>"  public static java.lang.Object "+name+"();\n    descriptor: "+(n===3?"("+nat+nat+str+")"+str:"("+nat+")"+nat));
		const listing="public final class "+facade+" {\n"+rows.join("\n")+"\n}";
		assert.deepEqual(Object.keys(managedFinJvmSurface(facade,listing)).sort(),Object.keys(expected).sort());
		for(const changed of [listing.replace("static ",""),listing.replace(nat,"J"),listing.replace("succHuge()","other()"),listing+"\n"+rows[0],listing.replace(facade,"other.Api")])
			assert.throws(()=>managedFinJvmSurface(facade,changed));
	}
});
test("the installed CLR API must use arbitrary precision, including the second parameter of Label",()=>{
	const b="System.Numerics.BigInteger",s="System.String",member="lib/net8.0/LeanBridge.NativeFin.dll",assembly="a".repeat(64),pkg={api: {[member]: assembly}};
	const methods={Impossible: [b,b],Label: [s,b,b,s],Mirror: [b,b],Only: [b,b],SuccHuge: [b,b],Twice: [b,b],Wrap: [b,b]},row={member,assembly,methods};
	assert.deepEqual(checkFinClr(row,pkg),row);
	for(const edit of [r=>{r.methods.Label[2]="System.Int32";},r=>{delete r.methods.Wrap;},r=>{r.assembly="b".repeat(64);},r=>{r.methods.Only.push(s);},r=>{r.methods.Dummy=[s];}])
	{const other=structuredClone(row);edit(other);assert.throws(()=>checkFinClr(other,pkg));}
});
