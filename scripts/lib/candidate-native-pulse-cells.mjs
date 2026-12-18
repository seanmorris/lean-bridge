/** @file Register only reviewed delivery signatures from the independently authenticated Pulse receipt. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";

/**
 * Return individual cell IDs for release evidence not present in the older inventory.
 * The reviewed scope is fixed here, never taken from self-declared coverage in the upload.
 *
 * @param ledger - Current candidate and approved VO receipt digest.
 * @param read - Retrieve original accepted evidence by name.
 */
export function nativePulseCells(ledger,read)
{
	const pin = ledger.nativePulseDelivery, evidence = "native-pulse-delivery";
	const bytes = read(evidence);
	assert.equal(sha256(bytes),pin.sha256,"Wrong Pulse receipt");
	const r = JSON.parse(bytes), cells = new Map(), digest = /^[a-f0-9]{64}$/u;
	assert.equal(r.schemaVersion,1); assert.equal(r.scope,evidence); assert.equal(r.candidate,ledger.candidate);
	assert.deepEqual(r.failures,[]); assert.equal(r.hosted.workflow,".github/workflows/candidate-native-delivery.yml");
	assert.equal(r.hosted.artifact.name,"candidate-native-delivery-"+r.candidate+"-"+r.verifier);
	assert.equal(r.hosted.artifact.apiDigest,"sha256:"+r.hosted.artifact.sha256);
	assert.deepEqual(Object.keys(r.results).sort(),["c","cpp"]);
	for(const [host,rows] of Object.entries(r.results))
	{
		assert.deepEqual(rows.map(row=>row.route),["ordinary","reviewed"]);
		assert.deepEqual(Object.keys(r.originals[host]).sort(),["first","second"]);
		for(const row of rows)
		{
			assert.equal(row.profile,"native-"+host+"-task-v1");
			assert.equal(row.archive.path,"archives/pulse-1.0.0-"+host+".tar.gz");
			for(const value of [row.archive.sha256,row.receiptSha256,row.sourceTreeSha256,row.componentIdentity,row.consumerSha256])
				assert.match(value,digest);
			for(const key of ["runtimeIdentity","bindingIrSha256"])
			{
				assert.match(row[key],digest); assert.equal(row[key],r.results.c[0][key]);
			}
			for(const original of Object.values(r.originals[host]))
			{
				assert.equal(original[row.route+"/package-set-receipt.json"],row.receiptSha256);
				for(const file of ["build.tap","replay.tap",row.route+"/acceptance.json",row.route+"/host-export-evidence.json",row.route+"/binding-ir.json"])
					assert.match(original[file],digest);
			}
			const path = row.route==="ordinary" ? "ordinary-source" : "reviewed-ir";
			for(const shape of ["task","cancellation","async-iterator"])
				cells.set([host,shape,path,"signature"].join("/"),{evidence,voComment: pin.voComment});
		}
	}
	assert.equal(cells.size,12);
	return cells;
}
