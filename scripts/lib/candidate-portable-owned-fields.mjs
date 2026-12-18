/** @file Only the public fields of Claim and Grant qualify: their checked constructors are not exported arguments. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const fieldHosts=["python","ruby","rust"],fieldRoutes=["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"];
export const fieldTargets={python: "pypi",ruby: "rubygems",rust: "cargo"};
export const portableOwnedTrees={
	"ordinary-full": "9bb31442ca6c893919f715b1169fe9841b77897596848476c84c4a1113e77aa1"
	, "ordinary-result-only": "a719088ae3a2ec405ef24929d5c4d6d8033e4a6815a4d2987285173630b4a106"
	, "reviewed-full": "53d7c87fa99c31e34134bd13e1f7960b56008043536c16ae5f9ac109b5cd4af6"
	, "reviewed-result-only": "41acc69661adcb10f76e4442b2f7f548290f8017ba5e3c1d70745683d73cde1d"
};
const sourcePins={
	python: ["7f49311c20febb75fc924ee25db27ec64ee525028a853ac39831ff4c35922c8f","b1e0b1cbb7b25387d6897a9b723a42de919ebf5bc1f50aa2c28e3dd07c6dc227"]
	, ruby: ["a55e86fbf55432cf34ee0e2593f7ea5bb80c94389dc1590798851a137fb20749","bc741565c03098debca5510f6619715736702506aea5d393a71d973e39b8c83a"]
	, rust: ["b2d7ba85bfca3f24bec610b2b5b2d0a2f50de24920d0788c6a9c3074ff2265ee","18ca2ec119059cc5a590e885dea66620352baefad4390559815a6e8c557639cc"]
};
const prefix="lean:OwnedCheckedRecords.",one=rows=>{assert.equal(rows.length,1);return rows[0];};
/**
 * Find the resource-bearing fields exposed by this binding.
 *
 * @param ir - Public binding IR for this author route.
 * @param full - Select the full ownership contract instead of the compact fixture.
 */
export function portableOwnedFieldSites(ir,full)
{
	const named=k=>({kind: "named",id: prefix+k}),type=k=>one(ir.types.filter(t=>t.id===prefix+k)),decl=k=>one(ir.declarations.filter(d=>d.id===prefix+k));
	const member=(t,n)=>one(type(t).fields.filter(f=>f.name===n)).type;
	assert.deepEqual([type("Ticket").kind,type("Ticket").representation,type("Claim").representation,member("Claim","holder")],["resource","identity","owned",named("Ticket")]);
	const sites=[{record: "Claim",field: "holder",shape: "resource",type: "Ticket"}];
	if(full)
	{
		for(const [op,record] of [["echoClaim","Claim"],["echoGrant","Grant"]])
		{
			const d=decl(op);assert.deepEqual([d.parameters.map(p=>p.type),d.result.type],[[named(record)],named(record)]);
		}
		assert.deepEqual(member("Grant","weight"),{kind: "primitive",name: "nat"});
		const r=decl("echoGrant").source.extensions["lean-lang.org/refinements"];
		for(const [site,ctor,positive] of [[r.parameters[0],"OwnedCheckedRecords.mkGrant","OwnedCheckedRecords.checkedPositive"],[r.result,null,null]])
		{
			assert.deepEqual([site.kind,site.name,site.constructor],["checked-record","OwnedCheckedRecords.Grant",ctor]);
			assert.deepEqual(one(site.fields.filter(f=>f.name==="weight")).refinement,{kind: "subtype",constructor: positive});
		}
		sites.push({record: "Grant",field: "weight",shape: "subtype",type: "Positive"});
	}else
	{
		assert.ok(!ir.declarations.some(d=>d.id===prefix+"echoClaim"||d.id===prefix+"echoGrant"));
		assert.deepEqual(decl("claimFor").result.type,{kind: "apply",constructor: "option",arguments: [named("Claim")]});
	}
	return sites;
}
/**
 * Read the original application for the selected resource representation.
 *
 * @param get - Read the named input from the candidate.
 * @param host - Downstream language or runtime profile.
 * @param full - Select the full ownership contract instead of the compact fixture.
 */
export function portableOwnedCaller(get,host,full)
{
	assert.ok(fieldHosts.includes(host));const ext={python: "py",ruby: "rb",rust: "rs"}[host],path="tests/fixtures/structured-types/owned-checked-record-"+(full?"":"result-only-")+host+"."+ext;
	const b=get(path);assert.equal(sha256(b),sourcePins[host][full?0:1],path);
	if(full)
	{
		for(const s of [
			"echoed.holder"
			, "echoed_grant.weight"
			, "claim preserves its resource"
			, "grant retains resource"
			, "nested Subtype and outer checked record accepted"

			, host==="rust"?"grant(&ticket, 0, 8)":"grant(ticket, 0, 8)"
			, host==="rust"?"grant(&ticket, 7, 3)":"grant(ticket, 7, 3)"])assert.ok(b.includes(s),host+": "+s);
	}
	return {path,sha256: sha256(b)};
}
/**
 * Check lifetime and identity observations from the installed client.
 *
 * @param entry - Package entry to inspect.
 * @param host - Downstream language or runtime profile.
 * @param full - Select the full ownership contract instead of the compact fixture.
 * @param python - Python client configuration for the selected host.
 */
export function checkPortableOwnedObservation(entry,host,full,python)
{
	const n=host==="rust"?(full?218:3):(full?219:5),o=entry.observations[host];
	assert.deepEqual([o.checks,o.relocatedChecks,o.consumerSha256],[n,n,sourcePins[host][full?0:1]]);
	const pkg=one(entry.packageSetReceipt.packages.filter(p=>p.target===fieldTargets[host]));
	const archive=one(pkg.artifacts);assert.deepEqual(entry.reassembled[host],{archive: archive.path.slice("archives/".length),sha256: archive.sha256});
	const c=entry.componentReceipts[host];assert.deepEqual([c.bindingIrSha256,c.runtimeIdentity],[entry.bindingIrSha256,pkg.runtimeIdentity]);
	if(host==="python")
	{
		assert.deepEqual([entry.versions.python,o.installation.python,o.installation.resolvedOffline],["Python "+python,python,true]);
		assert.deepEqual(o.installation.requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);
		if(python==="3.11.18")assert.equal(o.installation.dependency.sha256,"481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8");
		else
		{assert.equal(python,"3.12.16");assert.equal(o.installation.dependency,null);}
	}else assert.match(entry.versions[host],host==="rust"?/^rustc 1\.90\.0 /u:/^ruby 3\.3\.12 /u);
	return {archive: archive.sha256,runtime: c.runtimeIdentity,model: c.modelSha256,source: o.consumerSha256,checks: n,relocated: o.relocatedChecks};
}
/**
 * Hash an owned-field observation in canonical form.
 *
 * @param x - Recorded client result.
 */
export const ownedFieldDigest=x=>sha256(canonicalJson(x));
