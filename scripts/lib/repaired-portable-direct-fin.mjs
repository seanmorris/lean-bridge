/** @file Reinstall direct Fin archives by name and verify their selection against the receipt and original applications. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {readFile} from "node:fs/promises";
import {isAbsolute,join} from "node:path";
import {fileURLToPath} from "node:url";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {directPortable,portableFinOutput,portableFinBoundCallers} from "./candidate-direct-fin-portable.mjs";
import {checkPortableResolver} from "./successor-portable-checked-resolution.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
export const directFinParent="5fa2e6a1a17c69ab6a661197bb90de9c83831a6ede08280506b285b8f453ae5b";
/**
 * Compare every installed interpreter and execution location with the component's actual package identity.
 *
 * @param profile - Selected language.
 * @param traces - Reinstallation results (two Python interpreter versions, one Ruby or Rust host).
 * @param facts - Authenticated original releases, package internals and consumer observations.
 * @param pkg - Public name, version and archive from the release receipt.
 * @param named - Also compare the original producer's stock resolver and its fresh local counterpart.
 */
export function checkDirectFinInstalls(profile,traces,facts,pkg,named)
{
	const {checks,source,target}=directPortable[profile],p=facts.packages[profile],vendor=facts.release.vendor;
	assert.deepEqual(pkg.artifacts,[facts.release.archives[target]]);assert.equal(traces.length,profile==="python"?2:1);
	for(const [i,trace] of traces.entries())
	{
		assert.equal(trace.archive,p.archive);if(profile!=="ruby")assert.equal(trace.inner,p.inner);
		checkPortableResolver("native-fin",{profile,trace,pkg,client: source,bounds: portableFinBoundCallers[profile],vendor,version: ["3.11.18","3.12.16"][i],requires: p.requires});
		assert.deepEqual(trace.observations,[false,true].map(relocated=>({relocated,outputs: [profile+"-fin-ok:"+checks+"\n",portableFinOutput]})));
		assert.equal(facts.originals.length,2);
		for(const pass of facts.originals)
		{
			const original=pass.clients[profile][i];assert.deepEqual(original.observations,trace.observations);
			if(named)comparePortableInstalls(profile,original,trace);
		}
	}
}
/**
 * Execute unchanged callers against the exact selected distribution, first installed and then relocated.
 *
 * @param cwd - Product checkout for the original caller sources, not a source of installed packages.
 * @param root - Extracted original route.
 * @param facts - Verified archive, build and original execution details.
 * @param named - Original job also used stock named resolution, not a historical control.
 */
export async function reinstallDirectFinRoute(cwd,root,facts,named)
{
	const raw=join(root,"handoff/package-set-receipt.json"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: raw});
	assert.equal(result.receiptSha256,facts.release.receipt);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),["cargo","pypi","rubygems"]);
	const vendor=JSON.parse(await readFile(join(root,"vendor/dependencies.json")));assert.deepEqual(vendor,facts.release.vendor);
	const wrap=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");assert.ok(Array.isArray(wrap)&&wrap.every(s=>typeof s==="string"));if(wrap.length)assert.ok(isAbsolute(wrap[0]));
	const env=Object.fromEntries(["PATH","TMPDIR","LEAN_BRIDGE_COLLECTION_PYTHONS","LEAN_BRIDGE_RUBY","LEAN_BRIDGE_GEM","LEAN_BRIDGE_RUSTC","LEAN_BRIDGE_CARGO","LEAN_BRIDGE_SCRIPTING_RUNNER_JSON"].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
	const script=fileURLToPath(new URL("../reinstall-portable-checked-host.mjs",import.meta.url)),runs={};
	for(const [profile,{target}] of Object.entries(directPortable))
	{
		const pkg=receipt.packages.find(v=>v.target===target);
		const [exe,...args]=[...profile==="rust"?[]:wrap,process.execPath,script,cwd,root,"direct-fin",profile];
		const value=JSON.parse(runCleanStockApplication(exe,args,{env,cwd,timeout: 300000,maxBuffer: 4<<20})),traces=profile==="python"?value:[value];
		checkDirectFinInstalls(profile,traces,facts,pkg,named);
		runs[profile]=traces;console.error(profile+" "+facts.group.route+": direct Fin installed, called and relocated");
	}
	return runs;
}
