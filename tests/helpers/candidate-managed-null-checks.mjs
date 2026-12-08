/** @file Changing a nullable position or substituting a test run cannot qualify a managed release. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addManagedNullCells} from "../../scripts/lib/candidate-managed-null-cells.mjs";
import {checkManagedNullObservation} from "../../scripts/lib/candidate-managed-null-route.mjs";
import {managedPositions} from "../../scripts/lib/candidate-managed-null-origin.mjs";
import {installedNullPositions} from "../../scripts/lib/candidate-npm-contracts.mjs";
import {hostNullReviewedIr} from "./host-null-fixture.mjs";

test("managed HostNull credits only both replayed routes in each language, all or nothing",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=n=>readFileSync(new URL(n+".json",dir));
	const ledger=JSON.parse(read("ledger")),name="managed-host-null",raw=read(name),exact=new Map();
	assert.equal(addManagedNullCells(exact,{},()=>assert.fail("unqualified read")),0);
	assert.equal(addManagedNullCells(exact,ledger,read),30);
	for(const p of ["java","kotlin","dotnet"]) for(const route of ["ordinary-source","reviewed-ir"]) for(const position of managedPositions)
		assert.equal(exact.get([p,"host-null",route,position].join("/")).evidence,name);
	const last="dotnet/host-null/reviewed-ir/callback-result",collision=new Map([[last,"existing"]]);
	assert.throws(()=>addManagedNullCells(collision,ledger,read));assert.deepEqual([...collision],[[last,"existing"]]);
	for(const alter of [
		r=>{r.groups.dotnet.rows[1].local.dotnet.relocated="";}
		, r=>{r.groups.jvm.rows[0].local.java.archive=r.groups.jvm.rows[1].archive;}
		, r=>r.groups.jvm.rows[0].observations[0][0].positions.pop()
		, r=>{r.groups.jvm.rows[0].observations[1][1].nestedOptionDistinct=false;}
		, r=>{r.groups.jvm.rows[0].local.kotlin.classpathFilesSha256="0".repeat(64);}
		, r=>delete r.groups.dotnet.rows[1].local.dotnet.deployedFilesSha256
		, r=>{r.groups.dotnet.hosted.uploads.reviewed=r.groups.jvm.hosted.uploads.reviewed;}
		, r=>r.groups.dotnet.rows.reverse()
		, r=>{r.groups.dotnet.rows[0].builds[0].tap=r.groups.jvm.rows[0].builds[0].tap;}
		, r=>{r.hosted.job++;}
	]) {
		const r=JSON.parse(raw);alter(r);const b=Buffer.from(canonicalJson(r)),empty=new Map();
		const reports=Object.fromEntries(Object.entries(r.groups).map(([g,v])=>[g,sha256(canonicalJson(v))]));
		const pin={...ledger.managedHostNull,sha256: sha256(b),reports};
		assert.throws(()=>addManagedNullCells(empty,{...ledger,managedHostNull: pin},()=>b),String(alter));assert.equal(empty.size,0);
	}
});

test("HostNull must be explicit at the public boundary, not just somewhere in the IR",()=>{
	const ir=hostNullReviewedIr();assert.deepEqual(installedNullPositions(ir),managedPositions);
	for(const alter of [
		r=>r.types.find(t=>t.name==="Packet").fields.reverse()
		, r=>{const [a,b]=["echo","nullableOption"].map(n=>r.declarations.find(x=>x.id==="lean:HostNullDemo."+n));a.result.type=b.result.type;}
		, r=>{const cb=r.types.find(t=>t.kind==="callback");cb.callable.result.type=cb.callable.parameters[0].type;}
	]) {
		const broken=structuredClone(ir);alter(broken);assert.throws(()=>installedNullPositions(broken));
	}
});

test("a managed HostNull observation needs its exact caller, archive receipt, closed files and two installed executions",()=>{
	const hash="a".repeat(64),embedded={packageReceipt: "b".repeat(64),fileSet: "c".repeat(64)};
	for(const [g,p] of [["jvm","java"],["jvm","kotlin"],["dotnet","dotnet"]])
	{
		const obs={profile: p,consumerSha256: hash,checks: 22,offlineInstall: true,compilerFreePath: true,nestedOptionDistinct: true,positions: managedPositions,executions: [{checks: 22,relocated: false},{checks: 22,relocated: true}],receiptSha256: embedded.packageReceipt,packageFileSetSha256: embedded.fileSet,interpreterSha256: hash};
		for(const k of g==="jvm"?["classpathFilesSha256"]:["cacheFilesSha256","buildInputsSha256","deployedFilesSha256"]) obs[k]=hash;
		checkManagedNullObservation(obs,g,p,hash,embedded);
		for(const change of [{checks: 21},{executions: obs.executions.slice(0,1)},{positions: managedPositions.slice(1)},{consumerSha256: embedded.fileSet},{packageFileSetSha256: hash},{receiptSha256: hash},{nestedOptionDistinct: false},{compilerFreePath: false}])
			assert.throws(()=>checkManagedNullObservation({...obs,...change},g,p,hash,embedded));
	}
});
