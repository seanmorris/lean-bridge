/** @file Only terminal, independently replayed, component-specific collection jobs contribute fields. */
import assert from "node:assert/strict";
import {installedFieldPositions} from "./candidate-installed-fields-cells.mjs";
import {successorInstalledFieldLane} from "./candidate-installed-fields-origin.mjs";

export const collectionReceiptPins={
	dotnet: ["812b2de8ef97a105b00778b4f4f6bf06f8af72ee5fe6e6f12a5f932dc40d3157",48940425462,150523784349,16601844875,105750989,"sha256:d71c2207bc150b9a9706b1b52bfe8ec7050a29a613d97813d3e9f48eb70447e3"]
	, rust: ["a4a38510ba28550fd59950757e813cc6adb28d2e4d922187fcc936665db1fd13",48941228622,150526426807,16603235997,110920129,"sha256:ff68d4fa64fbf285d9b2b30453223148ff02301119ab4574ed8afadd31829025"]
	, python: ["dc73a261df128eaa068b8f24e6589d4ed6dabd3a19b4cfd23fe4ce2568931769",48944981060,150538538735,16604303624,105780978,"sha256:6623c96291ecdb6ce4260d5018e61fe925f62c1fcaf859a06eca833b4127777f"]
	, ruby: ["557bc493d941084c53a6758694564c0f0ec148a6a3939bb88b35cf96c6a0f1b2",48946210042,150542524454,16604029731,103110603,"sha256:b70b1f824f0f068393b1d7a563a068f9a6ffc4da3fe04bc473fe6ae190f44178"]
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
