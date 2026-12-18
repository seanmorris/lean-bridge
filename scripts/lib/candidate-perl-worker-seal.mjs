/** @file One installer-defined substitution. Neither the loader template nor the XS hash is optional. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
const marker=Buffer.from("__LEAN_BRIDGE_OWNED_XS_SHA256__");
/**
 * Verify the sealed Perl ownership record entry.
 *
 * @param manifest - Manifest of the installed package.
 * @param source - Original source or archive input.
 * @param xs - Loaded native XS image.
 */
export function perlOwnedRecordSealedEntry(manifest,source,xs)
{
	assert.equal(manifest.module,"LeanBridge::OwnedCheckedRecords");assert.ok(manifest.ownedValues);
	return sealedEntry(manifest,source,xs);
}
/**
 * Verify the sealed Perl worker entry.
 *
 * @param manifest - Manifest of the installed package.
 * @param source - Original source or archive input.
 * @param xs - Loaded native XS image.
 */
export function perlWorkerSealedEntry(manifest,source,xs)
{
	assert.ok(["LeanBridge::Workshop","LeanBridge::Peer"].includes(manifest.module));
	assert.equal(manifest.hostImports?.profile,"native-perl-task-v1");assert.ok(!manifest.ownedValues);
	return sealedEntry(manifest,source,xs);
}
/**
 * Verify the sealed paired application entry.
 *
 * @param manifest - Manifest of the installed package.
 * @param source - Original source or archive input.
 * @param xs - Loaded native XS image.
 */
export function perlPairSealedEntry(manifest,source,xs)
{
	assert.ok(["LeanBridge::Gauge","LeanBridge::Inspector"].includes(manifest.module));
	assert.equal(manifest.hostImports?.profile,"native-perl-host-v1");assert.ok(!manifest.hostImports.resourceLedger&&!manifest.ownedValues);
	return sealedEntry(manifest,source,xs);
}
/**
 * Verify the sealed cursor application entry.
 *
 * @param manifest - Manifest of the installed package.
 * @param source - Original source or archive input.
 * @param xs - Loaded native XS image.
 */
export function perlCursorSealedEntry(manifest,source,xs)
{
	assert.equal(manifest.module,"LeanBridge::Dials");
	assert.equal(manifest.syncIO?.profile,"native-perl-io-v1");
	assert.ok(!manifest.hostImports&&!manifest.taskDelivery&&!manifest.ownedValues);
	const ledger=manifest.syncIO.resourceLedger;
	assert.match(ledger.id,/^[a-f0-9]{64}$/u);
	assert.equal(ledger.library,"liblb_task_resources_"+ledger.id+".so");
	assert.match(ledger.sha256,/^[a-f0-9]{64}$/u);
	assert.equal(manifest.files["lib/LeanBridge/Dials/native/"+ledger.library],ledger.sha256);
	return sealedEntry(manifest,source,xs);
}
/**
 * The frozen generic CPAN tracer already checks this owned-value loader when it installs TariffQuotes.
 *
 * @param manifest - Manifest of the installed package.
 * @param source - Original source or archive input.
 * @param xs - Loaded native XS image.
 */
export function perlTariffSealedEntry(manifest,source,xs)
{
	assert.equal(manifest.module,"LeanBridge::TariffQuotes");assert.ok(!manifest.hostImports);
	assert.equal(manifest.ownedValues?.callbackArgumentIdentity,"canonical-while-live");
	assert.deepEqual(manifest.ownedValues.hostInputRecords,[{type: "lean:Owned.Tariff",input: "LeanBridge::TariffQuotes::TariffInput",fields: ["quote"],lifetime: "call"}]);
	return sealedEntry(manifest,source,xs);
}
/**
 * Match the loaded Perl source and XS image to the manifest.
 *
 * @param manifest - Manifest of the installed package.
 * @param source - Original source or archive input.
 * @param xs - Loaded native XS image.
 */
function sealedEntry(manifest,source,xs)
{
	const path=manifest.module.replaceAll("::","/")+".pm",sourceSha256=manifest.files["lib/"+path];
	assert.ok(Buffer.isBuffer(source));assert.equal(sha256(source),sourceSha256);
	const at=source.indexOf(marker);assert.ok(at>=0&&at===source.lastIndexOf(marker),"expected exactly one XS digest marker");
	assert.ok(typeof xs==="string" && xs.length===64 && /^[a-f0-9]+$/u.test(xs));
	const sealed=Buffer.concat([source.subarray(0,at),Buffer.from(xs),source.subarray(at+marker.length)]);
	return {path,sha256: sha256(sealed),origin: "sealed-xs-loader",sourceSha256};
}
/**
 * Observe the installed inventory, then let the independent checker validate it against archive bytes.
 *
 * @param manifest - Manifest of the installed package.
 * @param installation - Installed package and its runtime dependencies.
 * @param files - Files supplied to the downstream application.
 * @param base - Base directory of the installed modules.
 * @param loader - Native loader for the verified module.
 */
export function observeWorkerPerlTrace(manifest,installation,files,base,loader)
{
	return observeTrace(manifest,installation,files,base,perlWorkerSealedEntry(manifest,loader,installation.outputSha256));
}
/**
 * Trace the loaded Gauge and Inspector packages.
 *
 * @param manifest - Manifest of the installed package.
 * @param installation - Installed package and its runtime dependencies.
 * @param files - Files supplied to the downstream application.
 * @param base - Base directory of the installed modules.
 * @param loader - Native loader for the verified module.
 */
export function observePairPerlTrace(manifest,installation,files,base,loader)
{
	return observeTrace(manifest,installation,files,base,perlPairSealedEntry(manifest,loader,installation.outputSha256));
}
/**
 * Trace the files used by the installed cursor.
 *
 * @param manifest - Manifest of the installed package.
 * @param installation - Installed package and its runtime dependencies.
 * @param files - Files supplied to the downstream application.
 * @param base - Base directory of the installed modules.
 * @param loader - Native loader for the verified module.
 */
export function observeCursorPerlTrace(manifest,installation,files,base,loader)
{
	return observeTrace(manifest,installation,files,base,perlCursorSealedEntry(manifest,loader,installation.outputSha256));
}
/**
 * Compare the installed module paths with the sealed release.
 *
 * @param manifest - Manifest of the installed package.
 * @param installation - Installed package and its runtime dependencies.
 * @param files - Files supplied to the downstream application.
 * @param base - Base directory of the installed modules.
 * @param sealed - Authenticated package entry.
 */
function observeTrace(manifest,installation,files,base,sealed)
{
	const relative=manifest.module.replaceAll("::","/");
	const seen=path=>{const entry=files[base+path];assert.ok(entry,"missing installed "+path);return entry.sha256;};
	const payload=Object.keys(manifest.files).filter(p=>p.startsWith("lib/")).map(p=>{
		const path=p.slice(4),digest=seen(path);
		if(path===sealed.path)
{assert.equal(digest,sealed.sha256);return sealed;}
		assert.equal(digest,manifest.files[p]);return {path,sha256: digest,origin: "prepared-payload"};
	});
	const xs="auto/"+relative+"/"+relative.split("/").at(-1)+".so",digest=seen(xs);assert.equal(digest,installation.outputSha256);
	return {
		schemaVersion: 1
		, ecosystem: "cpan"
		, operation: installation.operation
		, runtimeIdentity: manifest.runtimeIdentity
		, nativePayloadUnchanged: true
		, files: [...payload,{path: xs,sha256: digest,origin: installation.operation}]};
}
