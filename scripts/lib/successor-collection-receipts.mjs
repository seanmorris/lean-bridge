/** @file Only terminal, independently replayed, component-specific collection jobs contribute fields. */
import assert from "node:assert/strict";
import {installedFieldPositions} from "./candidate-installed-fields-cells.mjs";
import {successorInstalledFieldLane} from "./candidate-installed-fields-origin.mjs";

export const collectionReceiptPins={
	dotnet: ["812b2de8ef97a105b00778b4f4f6bf06f8af72ee5fe6e6f12a5f932dc40d3157",48940425462,150523784349,16601844875,105750989,"sha256:d71c2207bc150b9a9706b1b52bfe8ec7050a29a613d97813d3e9f48eb70447e3"]
};
/**
 * Select a host independently of its receipt and recover the installed field IDs.
 *
 * @param host - Selected public consumer.
 * @param r - Checked compact receipt for this host.
 */
export function successorCollectionPositions(host,r)
{
	assert.ok(Object.hasOwn(collectionReceiptPins,host));const [,run,job,upload,bytes,digest]=collectionReceiptPins[host];
	const lane=successorInstalledFieldLane(host,run,job);
	assert.deepEqual([r.scope,r.suite,r.product,r.verifier],["successor-installed-collection-fields",lane.only,lane.artifactProduct,lane.verifier]);
	assert.deepEqual(r.hosted,{run,job,upload,bytes,digest,attempt: 1,conclusion: "success"});
	return installedFieldPositions(r,host);
}
