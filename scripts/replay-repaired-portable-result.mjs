/** @file Reopen the repaired wheel, gem and crate to check the outer Subtype return executed in each. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {inspectLanguageFinPackage} from "./lib/candidate-language-fin-archives.mjs";
import {readPortableCheckedReview} from "./lib/candidate-portable-checked.mjs";
import {positiveSource,positiveExportResult} from "./lib/candidate-portable-subtype-result.mjs";
import {verifiedPortableRepairCases} from "./lib/repaired-portable-receipts.mjs";
import {installedExportReturns,repairedPortableResultCases,resultProbes} from "./lib/repaired-portable-result.mjs";
import {weightClients,weightedFieldSite,weightSource} from "./lib/repaired-weighted-field.mjs";

const [reviewFile,output,...extra]=process.argv.slice(2),field=extra[0]==="--weighted-field";assert.ok(reviewFile&&output);assert.deepEqual(extra,field?["--weighted-field"]:[]);
const suite=field?"callback-checked-record":"callback-subtype",module=field?"CallbackCheckedRecords":"CallbackSubtypes",source=field?weightSource:positiveSource;
const inspect=field?weightedFieldSite:positiveExportResult,clientsByHost=field?weightClients:resultProbes;
const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/portable-"+suite+".json",import.meta.url));
verifiedPortableRepairCases(suite,raw);const p=JSON.parse(raw),review=await readPortableCheckedReview(suite,reviewFile),site=inspect(review);
const cwd=fileURLToPath(new URL("../",import.meta.url)),blob=(rev,file)=>execFileSync("git",["show",rev+":"+file],{cwd});
assert.equal(sha256(blob(p.candidate,"tests/fixtures/onboarding/"+suite+"s/"+module+".lean")),source);
for(const [host,{ext,digest}] of Object.entries(clientsByHost))
	assert.equal(sha256(field?blob(p.candidate,"tests/fixtures/"+suite+"-consumers/"+host+"."+ext):blob(p.verifier,"scripts/fixtures/candidate-checked-callbacks/subtype."+ext)),digest);
const routes={};
for(const [route,u] of Object.entries(p.uploads))
{
	const a=JSON.parse(corpusApi("artifacts/"+u.id)),row=p.routes[route];
	assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.digest,a.size_in_bytes,a.expired],[u.id,p.run,p.verifier,u.digest,u.bytes,false]);
	routes[route]=await withBoundedCandidateArchive(a,null,205,async root=>{
		const mb=await readFile(join(root,"model.json")),m=JSON.parse(mb),cb=await readFile(join(root,"comparison.json"));
		assert.deepEqual([sha256(mb),hashBindingIr(m.bindingIr),sha256(cb)],[row.model,row.binding,row.comparison]);
		assert.deepEqual(inspect(m.bindingIr),site);assert.equal(m.sourceIdentity.modules.find(x=>x.module===module)?.source.sha256,source);
		assert.deepEqual(JSON.parse(cb).runs,row.runs);
		const dir=join(root,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
		assert.deepEqual([result.receiptSha256,receipt.source.treeSha256],[row.receipt,row.sourceTree]);
		const clients={};
		for(const h of Object.keys(clientsByHost))
		{
			const pkg=receipt.packages.find(x=>x.target===row.packages[h].target),{facts}=await inspectLanguageFinPackage(dir,pkg,route,suite,review);
			assert.deepEqual(facts,row.packages[h]);assert.equal(facts.model,sha256(mb));clients[h]=installedExportReturns(h,row,field);
		}
		return {upload: u.id,model: row.model,binding: row.binding,receipt: row.receipt,site,clients};
	});
	console.log(route+": verified the "+(field?"Weighted.weight field":"outer result")+" against the shipped wheel, gem and crate");
}
const witness={scope: field?"repaired-positive-subtype-field":"repaired-positive-subtype-export-result",product: p.candidate,parent: sha256(raw),source,routes};
witness.positions=repairedPortableResultCases(raw,witness,field);await writeFile(resolve(output),canonicalJson(witness),{flag: "wx"});
console.log(witness.positions.length+" installed Subtype "+(field?"fields":"results"));
