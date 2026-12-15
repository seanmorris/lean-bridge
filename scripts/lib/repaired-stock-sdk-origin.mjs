/** @file Select a specific product's producer, original public test and handoff layout before executing an SDK. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {signatureControl,checkSignatureCaptures} from "./repaired-signature-builds.mjs";
import {dependentSdkControl,checkDependentBuilds} from "./repaired-dependent-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
/**
 * Locate the original installation test for a signature family.
 *
 * @param family - Signature family exercised by the application.
 * @param kind - Installation test variant for this family.
 */
export const signatureTestPath=(family,kind)=>family==="dependent-fin"?"tests/managed-dependent-fin.test.mjs":"tests/"+family+"-"+kind+"-installed.test.mjs";
/**
 * Verify the stock SDK producer for this signature family.
 *
 * @param family - Signature family exercised by the application.
 * @param cert - Producer certificate for the selected release.
 */
export async function checkStockSdkProducer(family,cert)
{
	const fin=family==="dependent-fin",old=fin?await dependentSdkControl():await signatureControl(family);
	if(cert.product===old.product)
	{assert.deepEqual(cert,old);return old;}
	const {hosted,comparison,...c}=cert;assert.equal(comparison,sha256(canonicalJson(c)));assert.equal(cert.product,workshopPackageProduct);
	if(fin)
	{
		assert.deepEqual([cert.verifier,hosted.run,hosted.job,cert.harness,cert.test],["38d8fba3577b5751e73add3c679b0190a0c4edfc",49058870287,150905452869,cert.product,old.test]);
		assert.equal(cert.captureHash,checkDependentBuilds(cert.captures,cert.rows,old));
	}else
	{
		assert.deepEqual([cert.verifier,hosted.run,hosted.job,cert.family],["cff98c930313f69936d89a811767d386046ab639",49057311340,150900417436,family]);
		assert.equal(cert.captureHash,checkSignatureCaptures(cert.captures,cert.rows,old));assert.deepEqual(cert.tests,old.tests);
	}
	return old;
}
