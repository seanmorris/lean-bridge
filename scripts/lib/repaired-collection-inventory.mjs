/** @file Credit only installed collection fields witnessed on both original and repaired package builds. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {installedFieldPositions} from "./candidate-installed-fields-cells.mjs";
import {successorInstalledFieldLane} from "./candidate-installed-fields-origin.mjs";
import {checkCollectionInputs} from "./repaired-collection-inputs.mjs";
import {collectionReceiptPins,successorCollectionPositions} from "./successor-collection-receipts.mjs";

/**
 * Compare the exact compiler inputs and completed host outcomes while admitting only the known overlap.
 *
 * @param previous - Approved earlier release receipt.
 * @param controls - Independent stock package-manager installs of those earlier archives.
 * @param r - Original repaired upload and newly installed clients.
 * @param existing - Positions already covered on the repaired product.
 */
export function repairedDotnetCollectionPositions(previous,controls,r,existing)
{
	const host="dotnet",old=JSON.parse(previous),control=JSON.parse(controls),parent=sha256(previous);
	assert.equal(parent,collectionReceiptPins[host][0]);const expected=successorCollectionPositions(host,old);
	assert.equal(sha256(controls),"897ac91e9bfb9b2fee3a30edec6391767f12873872371f20b41b3bd6fc15ee1f");
	assert.deepEqual([control.scope,control.parent,control.product],["historical-collection-dotnet-installs",parent,old.product]);
	const run=49001773476,job=150719971800,lane=successorInstalledFieldLane(host,run,job,true);
	assert.deepEqual([r.scope,r.suite,r.product,r.verifier],["repaired-collection-fields-replay",lane.only,lane.artifactProduct,lane.verifier]);
	assert.deepEqual(r.hosted,{run,job,attempt: 1,conclusion: "success",upload: 16627994612,bytes: 105750989,digest: "sha256:b11e06bc0a6db4e560dba11cab0f2c8d84f0b8999f6551c2b7fe62a2ca8df896"});
	const ids=installedFieldPositions(r,host);assert.deepEqual(ids,expected);assert.equal(r.named.length,2);
	assert.equal(r.inputs,checkCollectionInputs(host,{test: r.test,caller: r.caller,trees: r.routes.map(x=>x.sourceTree)}));
	for(const [index,row] of r.routes.entries())
	{
		const prior=old.routes[index],named=r.named[index],before=control.named[index];
		for(const k of ["archive","path","host","sourceTree","binding","runtime","facade","inner","fileSet","fields","calls"])assert.deepEqual(row[k],prior[k],k);
		const {deployed,...facts}=named,{deployed: compiledBefore,...earlier}=before;
		assert.match(deployed,/^[0-9a-f]{64}$/u);assert.match(compiledBefore,/^[0-9a-f]{64}$/u);
		assert.deepEqual(facts,earlier);assert.deepEqual([facts.archive,facts.inner,facts.caller],[row.archive.sha256,row.inner,r.caller]);
		const [c]=row.calls,output=["collections-dotnet-ok",c.checks,c.calls,c.rejected].join(":");
		assert.deepEqual([facts.installed,facts.relocated,facts.sdk,facts.version],[output,output,"8.0.424",c.version]);
		assert.deepEqual(facts.resolved.requested,{"Lean.Collections": "[1.0.0, 1.0.0]"});assert.equal(facts.resolved.resolved,"Lean.Collections/1.0.0");
	}
	assert.deepEqual(ids.filter(id=>existing.has(id)),["dotnet/array/ordinary-source/field","dotnet/array/reviewed-ir/field"]);
	return ids.filter(id=>!existing.has(id));
}
