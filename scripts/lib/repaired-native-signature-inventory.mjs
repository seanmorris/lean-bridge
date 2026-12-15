/** @file Join matching historical and repaired producer receipts to the independent stock installations on each release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkSignatureApplication} from "./repaired-signature-applications.mjs";
import {signatureTestPath} from "./repaired-stock-sdk-origin.mjs";
import {signatureControl,checkSignatureCaptures} from "./repaired-signature-builds.mjs";
import {defaultsUploadSpec,proofSdkUploadSpec,verifiedDefaultsPositions} from "./successor-native-defaults-upload.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),repo=fileURLToPath(new URL("../..",import.meta.url));
export const stockSignatureControls={
	"optional-parameter": {stem: "optional",receipt: "eea510ba43c067b2e5352b12322c380e675740f69ec2fa15ed6fa9106bb29f23",upload: 16652297927,bytes: 330398893,digest: "sha256:eb9357ce4396c78e42d2264b78092c25f53db93700825d13c022a5d68df7e499"}
	, "direct-proof-erasure": {stem: "proof",receipt: "948d40d97350c0be4d73c83d542705139336e924c9c54ecf13e28aaa713cbb66",upload: 16652618901,bytes: 324104455,digest: "sha256:edeb12d6b6edfef75ec5b238f57700d01f5e3bbe2b1cd9a65ed313d8545997a0"}
};
/**
 * Check a native application against its signature family and producer certificate.
 *
 * @param family - Native signature family selected for the comparison.
 * @param cert - Producer certificate for the selected packages.
 * @param apps - Execution results from the installed applications.
 */
export function checkStockRecord(family,cert,apps)
{
	const {records,...shared}=apps;assert.equal(records.length,cert.rows.length);
	const test=Object.fromEntries(["native","wit"].map(kind=>[kind,execFileSync("git",["-C",repo,"show",(cert.harness??cert.product)+":"+signatureTestPath(family,kind)])]));
	for(const [i,row] of cert.rows.entries())checkSignatureApplication(family,cert,row,{...shared,application: records[i]},test[row.profile==="wit-wasi"?"wit":"native"]);
}
/**
 * Join original controls and repaired installations for a single signature family.
 *
 * @param family - Native signature family selected for the comparison.
 * @param controlBytes - Original installation control, before decoding and verification.
 * @param cert - Producer certificate for the selected packages.
 * @param apps - Execution results from the installed applications.
 * @param existing - Positions already credited by other release receipts.
 */
export async function repairedStockSignatureCases(family,controlBytes,cert,apps,existing)
{
	const control=stockSignatureControls[family];assert.ok(control);assert.equal(sha256(controlBytes),control.receipt);
	const old=await signatureControl(family),spec=family==="optional-parameter"?defaultsUploadSpec:proofSdkUploadSpec;
	const ids=verifiedDefaultsPositions(old,spec),original=JSON.parse(controlBytes);checkStockRecord(family,old,original);
	const {hosted,comparison,...comparisonBody}=cert;
	assert.deepEqual([cert.family,cert.product,cert.verifier,hosted.run,hosted.job,hosted.attempt],[family,workshopPackageProduct,"cff98c930313f69936d89a811767d386046ab639",49057311340,150900417436,1]);
	assert.deepEqual([hosted.upload,hosted.bytes,hosted.digest,hosted.log],[control.upload,control.bytes,control.digest,"53019dbfa6779c8168bab6259b0d23f51d8a8c47886ef95b74f315845f1fe372"]);
	assert.deepEqual(cert.tests,old.tests);assert.deepEqual(Object.keys(cert.taps).sort(),Object.keys(old.taps).sort());
	for(const b of Object.values(cert.taps))assert.match(b,/^[0-9a-f]{64}$/u);
	assert.equal(comparison,hash(comparisonBody));assert.equal(cert.captureHash,checkSignatureCaptures(cert.captures,cert.rows,old));
	assert.deepEqual(spec.positions(cert.rows,workshopPackageProduct),ids);checkStockRecord(family,cert,apps);
	for(const [i,r] of cert.rows.entries())
	{
		const prev=old.rows[i],projected=structuredClone(prev);
		projected.summary.producerCommit=cert.product;projected.report=r.report;
		// CI applications are built outside the shipped archive, in private temp roots.
		if(family==="optional-parameter"&&r.profile==="cpp")
		{
			projected.binary=r.binary;for(const s of Object.values(projected.deployment))s.binary=r.binary;
		}
		if(family==="direct-proof-erasure"&&r.profile!=="wit-wasi")projected.stock.binaries["proof-config"]=r.stock.binaries["proof-config"];
		assert.deepEqual(r,projected,"package or hosted behavior changed on "+r.route+"/"+r.profile);
	}
	// Exact public programs in our fixed-layout container must match even for the CMake client.
	assert.deepEqual(apps.records,original.records);
	for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
/**
 * Collect the native signatures verified by stock applications.
 *
 * @param bytes - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedStockSignatures(bytes,existing)
{
	const pins={"optional-parameter": "9a83a02dca23e68ee10140f0b9e94d62a9de24f24140b7fd78955d6f0e1a338f","direct-proof-erasure": "6e532a9170775bac80c8807f114327c2eeb28f1eec941aabdb3658f992ad5b2e"};
	const positions=[],seen=new Set(existing);
	for(const [family,pin] of Object.entries(pins))
	{
		const base="native-"+stockSignatureControls[family].stem+"-signature",raw=await bytes(base+".json");assert.equal(sha256(raw),pin);
		const r=JSON.parse(raw),ids=await repairedStockSignatureCases(family,await bytes(base+"-control.json"),r.producer,r.applications,seen);
		assert.deepEqual(ids,r.positions);for(const id of ids)
		{seen.add(id);positions.push(id);}
	}
	return positions;
}
