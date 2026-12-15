/** @file Verify the current consumer's own restore first; then compare its public observations with the earlier control. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {verifiedRepairedNugetCases} from "./repaired-system-receipts.mjs";
import {verifiedRepairedJvmCases} from "./successor-jvm-corpus.mjs";
import {managedUnitPositions} from "./successor-managed-field-witnesses.mjs";
const controls={jvm: "acffa621dcc6902d9e47d7182082320be4d93104a1b64233a7bea31299fcaa34",nuget: "b66090ecfdf1ac18f50816717ab9f75c12cf518d7f590dab4ec11d3ce168c0ae"};
const receipts={jvm: "4905bb637dde7b757274323f4b5288d7b6df4a90c1c43bd72a52f546be2f3ac6",nuget: "210c0c69d47966db808bbb5577b718a98743fb07f64ccf521b2939b0bf2ee39b"};
/**
 * Read the original and repaired Unit packages and their separate consumer receipts.
 *
 * @param bytes - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedManagedUnitPositions(bytes,existing)
{
	const ids=[];
	for(const [group,pin] of Object.entries(receipts))
	{
		const parent=group+"-corpus-hosted.json",name=group+"-unit-restore.json",base="../successor-c601940/",b=await bytes(name);
		assert.equal(sha256(b),pin);ids.push(...repairedUnitPositions(group,await bytes(base+parent),await bytes(base+name),await bytes(parent),JSON.parse(b),new Set([...existing,...ids])));
	}
	assert.equal(new Set(ids).size,6);return ids;
}
/**
 * Compare restored Unit packages and public results against the corresponding control.
 *
 * @param group - Managed host and suite selected for this replay.
 * @param oldParent - Original parent build receipt.
 * @param controlRaw - Encoded stock installation control for the original release.
 * @param currentParent - Repaired parent build receipt.
 * @param r - Receipt for the repaired release.
 * @param existing - Positions already credited by other release receipts.
 */
export function repairedUnitPositions(group,oldParent,controlRaw,currentParent,r,existing)
{
	assert.ok(Object.hasOwn(controls,group));assert.equal(sha256(controlRaw),controls[group]);
	const jvm=group==="jvm",host=jvm?"jvm":"dotnet",old=JSON.parse(controlRaw),parent=JSON.parse(currentParent);
	if(jvm)verifiedRepairedJvmCases(oldParent,currentParent);else verifiedRepairedNugetCases(currentParent,oldParent);
	const original=managedUnitPositions(old,JSON.parse(oldParent),host),ids=managedUnitPositions(r,parent,host,true);
	assert.deepEqual(ids,original);assert.notEqual(r.upload,old.upload);
	// Product and originating upload necessarily differ. Installed tools, caller binaries, package members and all outcomes must not.
	for(const k of ["schemaVersion","image","distribution","tools","caller"])assert.deepEqual(r[k],old[k]);
	if(jvm)assert.deepEqual([r.stdout,r.observation],[old.stdout,old.observation]);
	for(const [i,row] of r.routes.entries())
	{
		const resolved=parent.installs.callables[row.route];
		if(jvm)
		{
			assert.deepEqual(row.resolved,resolved);assert.deepEqual(row,old.routes[i]);
		}else
		{
			const {resolution,...rest}=row;assert.deepEqual(resolution,{direct: resolved.direct,nugetSha512: resolved.nugetSha512});
			assert.deepEqual([row.files,row.archive,row.inner,row.assembly],[resolved.native,resolved.archive,resolved.receipt,resolved.assembly]);
			assert.deepEqual(rest,old.routes[i]);
		}
	}
	for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
