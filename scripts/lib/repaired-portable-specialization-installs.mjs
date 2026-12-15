/** @file Independently install the specialized component by name, then exercise its original and boundary callers. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {readFile} from "node:fs/promises";
import {isAbsolute,join} from "node:path";
import {fileURLToPath} from "node:url";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {signaturePortableSources} from "./candidate-portable-specialization-replay.mjs";
import {portableSignatureCounts,portableSignatureOutput} from "./candidate-specialization-portable.mjs";
import {checkPortableResolver} from "./successor-portable-checked-resolution.mjs";
export const portableSpecializationParent="7d6e7ddbc9dc021f3aed467bfaa6a43ccab88e0bcd3e5d46c8335f706e4595aa";

/**
 * Check installed portable specializations and their vendor dependencies.
 *
 * @param facts - Expected package metadata and hashes.
 * @param options - Installed packages, vendored dependencies and application results.
 * @param options.packages - Packages supplied to the installed application.
 * @param options.vendor - Vendored dependencies for the offline consumer.
 * @param options.runs - Completed application executions.
 */
export function checkPortableSpecializationInstalls(facts,{packages,vendor,runs})
{
	const profiles=Object.keys(finLanguages);
	assert.deepEqual(facts.unavailable,[]);assert.deepEqual(Object.keys(runs).sort(),[...profiles].sort());
	assert.deepEqual(packages.map(p=>p.target).sort(),["cargo","pypi","rubygems"]);
	assert.deepEqual(packages.flatMap(p=>p.artifacts),facts.archives);
	assert.deepEqual([vendor.sha256,vendor.lockSha256,vendor.packages.length],[facts.rows.rust.vendor.archive,facts.rows.rust.vendor.lock,facts.rows.rust.vendor.packages]);
	for(const h of profiles)
	{
		const row=facts.rows[h],pkg=packages.find(p=>p.target===finLanguages[h].target);
		assert.deepEqual([pkg.runtimeIdentity,pkg.artifacts[0].sha256],[row.runtime,row.archive]);
		assert.equal(runs[h].length,h==="python"?2:1);assert.equal(row.runs.length,runs[h].length);
		for(const [i,t] of runs[h].entries())
		{
			const original=row.runs[i],client=facts.sources[signaturePortableSources.client(h)],bounds=facts.sources[signaturePortableSources.boundary(h)];
			checkPortableResolver("specialized",{profile: h,trace: t,pkg,client,bounds,vendor,version: ["3.11.18","3.12.16"][i],requires: original.requires});
			assert.deepEqual([t.source,t.bounds,t.observations],[original.source,original.bounds,original.observations]);
			assert.deepEqual(t.observations,[false,true].map(relocated=>({relocated,outputs: ["specialization-ok:"+portableSignatureCounts[h]+"\n",portableSignatureOutput]})));
			if(h!=="ruby")assert.equal(t.inner,row.inner);
			if(h==="rust")
			{assert.deepEqual(t.probes,original.probes);assert.deepEqual(Object.keys(t.probes.refused).sort(),["choose","duplicate","echo","first"]);assert.equal(t.probes.recovery,true);}
		}
	}
}
/**
 * Reinstall portable specialization packages in isolated consumers.
 *
 * @param cwd - Working directory of the source checkout.
 * @param root - Root directory for this isolated replay.
 * @param facts - Expected package metadata and hashes.
 */
export async function reinstallPortableSpecializations(cwd,root,facts)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"handoff/package-set-receipt.json")});
	assert.equal(result.receiptSha256,facts.receipt);
	const vendor=JSON.parse(await readFile(join(root,"vendor/dependencies.json"))),runs={};
	const wrapper=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");assert.ok(Array.isArray(wrapper)&&wrapper.every(a=>typeof a==="string")&&(!wrapper.length||isAbsolute(wrapper[0])));
	const env=Object.fromEntries(["PATH","TMPDIR","LEAN_BRIDGE_SCRIPTING_RUNNER_JSON","LEAN_BRIDGE_COLLECTION_PYTHONS","LEAN_BRIDGE_RUBY","LEAN_BRIDGE_GEM","LEAN_BRIDGE_RUSTC","LEAN_BRIDGE_CARGO"].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
	const script=fileURLToPath(new URL("../reinstall-portable-checked-host.mjs",import.meta.url));
	for(const h of Object.keys(finLanguages))
	{
		const [bin,...args]=[...(h==="rust"?[]:wrapper),process.execPath,script,cwd,root,"specializations",h];
		const r=JSON.parse(runCleanStockApplication(bin,args,{env,cwd,maxBuffer: 4<<20,timeout: 300000}));runs[h]=h==="python"?r:[r];
		console.error(facts.route+" "+h+": installed and relocated specialization callers");
	}
	const out={packages: receipt.packages,vendor,runs};checkPortableSpecializationInstalls(facts,out);return out;
}
