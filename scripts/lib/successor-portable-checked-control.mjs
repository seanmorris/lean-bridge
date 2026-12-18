/** @file Rehearse public package-manager selection against the original historical portable releases. */
import assert from "node:assert/strict";
import {copyFile,mkdir,readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./candidate-bounded-archive.mjs";
import {inspectLanguageFinPackage} from "./candidate-language-fin-archives.mjs";
import {runLanguageFinClient} from "./candidate-language-fin-clients.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {portableChecked,portableCheckedClient} from "./candidate-portable-checked.mjs";
import {checkNamedPortableTrace} from "./successor-portable-checked-resolution.mjs";

/**
 * Test each real installer without counting the old release as fixed-product coverage.
 *
 * @param options - Pinned reviewed suite, immutable caller sources and interpreter paths.
 */
export async function runFrozenCheckedInstall(options)
{
	const {suite,route,env,load,clients,floors,review}=options;
	const pins={"callback-checked-record": "de699fa10cf7f76682a4e4c6f66c4ea143b62c9271836799dff7ab7354541df9","callback-subtype": "37237d039c1103b79fad973c281c5a02b2f6450f14d49c8bf9262419f22fdadb"};
	const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/portable-"+suite+".json",import.meta.url));assert.equal(sha256(b),pins[suite]);
	const r=JSON.parse(b),h=r.uploads[route],prior=r.routes[route];assert.equal(prior.comparison,h.comparison);
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	await withBoundedCandidateArchive({id: h.id,digest: h.digest,size_in_bytes: h.bytes},process.env.LEAN_BRIDGE_CHECKED_CONTROL_ZIP,256,async dir=>{
		const handoff=join(dir,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		assert.equal(result.receiptSha256,prior.receipt);const record=JSON.parse(await readFile(join(dir,"vendor/dependencies.json")));
		const deps={record,path: join(dir,"vendor",record.archive)},typing=prior.runs.python[0].dependency;
		if(typing)
		{
			const tmp=join(dir,"control-wheels");await mkdir(join(tmp,typing.version),{recursive: true});
			const original=join(dir,typing.archive);assert.equal(sha256(await readFile(original)),typing.sha256);
			await copyFile(original,join(tmp,typing.version,typing.archive));process.env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS=tmp;
		}
		const selected=process.env.LEAN_BRIDGE_CHECKED_CONTROL_HOST;if(selected)assert.ok(Object.hasOwn(finLanguages,selected));
		for(const [profile,{target}] of Object.entries(finLanguages))
		{
			if(selected&&selected!==profile)continue;
			const pkg=receipt.packages.find(p=>p.target===target),{facts}=await inspectLanguageFinPackage(handoff,pkg,route,suite,review);
			assert.deepEqual(facts,prior.packages[profile]);const policy=portableCheckedClient(suite,profile);
			for(const python of profile==="python"?floors:[undefined])
			{
				const trace=await runLanguageFinClient({profile,load,handoff,pkg,...clients[profile],env,python,deps,requestName: portableChecked[suite].name,policy});
				const i=floors.indexOf(python);
				checkNamedPortableTrace({suite,profile,trace,pkg,vendor: record,version: ["3.11.18","3.12.16"][i],requires: facts.requires,client: sha256(clients[profile].source),bounds: sha256(clients[profile].bounds)});
				console.log(suite,route,profile,trace.version??"",trace.resolution.requested,"ran both original callers before and after relocation");
			}
		}
	});
}
