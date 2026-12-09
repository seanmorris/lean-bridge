/** @file Keep result-only assemblies distinct and reject invented CLR fields or constructor inputs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkOwnedNugetSurfaces} from "../../scripts/lib/candidate-owned-nuget-surface.mjs";
import {installedOwnedCaller} from "../../scripts/lib/candidate-owned-installed-shapes.mjs";

test("NuGet evidence requires the proof-free CLR layout and the correct public method set on every route",()=>{
	const claim={properties: ["Holder","Quota"],fields: [],constructors: [["Holder","Quota"]]};
	const grant={properties: ["Holder","Limit","Weight"],fields: [],constructors: [["Holder","Weight","Limit"]]};
	const full=["ClaimFor","EchoClaim","EchoGrant","NewTicket","Serial","WithClaimCallback"];
	const routes=[0,1,2,3].map(i=>({
		member: "lib/net8.0/LeanBridge.OwnedCheckedRecords.dll"
		, assembly: String(i+1).repeat(64)
		, claim: structuredClone(claim)
		, grant: i%2===0?structuredClone(grant):null
		, methods: i%2===0?[...full]:["ClaimFor","NewTicket","Serial"]}));
	assert.deepEqual(checkOwnedNugetSurfaces(routes),routes);
	for(const mutate of [
		a=>a[0].claim.properties.push("Bounded")
		, a=>a[2].claim.fields.push("Proof")
		, a=>a[0].claim.constructors.push(["Holder","Quota","Bounded"])
		, a=>a[2].grant.constructors[0].reverse()
		, a=>a[1].methods.push("WithClaimCallback")
		, a=>{a[3].grant=a[0].grant;}
		, a=>{a[0].assembly=a[1].assembly;}]){
		const copy=structuredClone(routes);mutate(copy);assert.throws(()=>checkOwnedNugetSurfaces(copy));
		}
});

test("full and result-only CLR observations require their own installed source caller",()=>{
	const read=p=>readFileSync(new URL("../../"+p,import.meta.url));
	const full=installedOwnedCaller("dotnet",true,read),limited=installedOwnedCaller("dotnet",false,read);
	assert.equal(full.source,full.installed);assert.equal(limited.source,limited.installed);
	assert.notEqual(full.installed,limited.installed);
	assert.throws(()=>installedOwnedCaller("dotnet",false,p=>read(p.replace("result-only-dotnet.cs","dotnet.cs"))));
});
