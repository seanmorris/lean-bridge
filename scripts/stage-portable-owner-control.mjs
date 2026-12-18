/** @file Authenticate one original Claim release on both builds and retain only its exact first handoff for replay. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,cp,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as product} from "./lib/candidate-npm-corpus.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {fieldHosts,fieldRoutes,fieldTargets,checkPortableOwnedObservation} from "./lib/candidate-portable-owned-fields.mjs";
import {portableOwnedFieldKeys} from "./lib/candidate-portable-owned-field-cells.mjs";
import {inspectOwnedFieldArchive} from "./lib/candidate-portable-owned-field-archive.mjs";
const [checkout,route,destination,...extra]=process.argv.slice(2);assert.ok(fieldRoutes.includes(route)&&destination&&!extra.length);
const cwd=await realpath(checkout),out=resolve(destination),repo=fileURLToPath(new URL("../",import.meta.url)),git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const raw=await readFile(join(repo,"docs/evidence/candidate-226b7fe8/portable-owned-fields.json"));assert.equal(sha256(raw),"f57841e32c4f411a9b0e98e3ccb25f2cfa10b31f252ba501c8b2b4eddc53ef90");const old=JSON.parse(raw);assert.equal(portableOwnedFieldKeys(old).length,10);
const inputs=JSON.parse(execFileSync(process.execPath,[join(repo,"scripts/run-candidate-portable-owned-fields.mjs"),cwd,"--preflight"],{cwd}));assert.deepEqual(inputs,old.inputs);
const {ownedCheckedRecordLanguageSelection: select}=await import(pathToFileURL(join(cwd,"tests/helpers/owned-checked-record-language-fixture.mjs"))),selected=select(route,fieldHosts),hash=v=>sha256(canonicalJson(v));
const lane={tag: "portable-owned-fields",run: 48341166603,job: 148435700315,verifier: "c0ddd0d59afd8877a95768588cdcd1bba6131799",workflow: "candidate-portable-owned-fields.yml",title: "Verify owned record fields in the wheel, gem and crate",setup: ["Check out the verifier","Check out the immutable candidate","Check the exact inputs and install pinned Lean and Rust","Select pinned downstream tools","Prepare the locked Python support wheel"],execution: "Exercise the candidate's installed field consumers twice"};
const origin=namedCandidateUploads(lane,["control",...fieldRoutes],k=>"Retain "+k+" owned-field evidence",{maxArchiveMiB: 384});assert.deepEqual(origin.pins,old.hosted.uploads);assert.equal(sha256(origin.log),old.log);
const reports=await withBoundedCandidateArchive(origin.uploads.control,null,16,async root=>{
	const c=JSON.parse(await readFile(join(root,"comparison.json")));assert.deepEqual(c.inputs,inputs);assert.deepEqual(c.trials,old.trials);assert.equal(hash(c),old.comparison);
	const reports={};for(const [i,pass] of ["first","second"].entries())
{
		const b=await readFile(join(root,pass,"report.json"));assert.equal(sha256(b),old.trials[i].report);reports[pass]=JSON.parse(b);assert.deepEqual(reports[pass].reports.map(r=>r.route),fieldRoutes);
		for(const row of reports[pass].reports)for(const host of fieldHosts)checkPortableOwnedObservation(row,host,row.route.endsWith("-full"),i?"3.12.16":"3.11.18");
}return reports;
});
await mkdir(out);const rows={},opened={};
await withBoundedCandidateArchive(origin.uploads[route],null,384,async root=>{
	const paths=[];for(const pass of ["first","second"])
{const dir=join(root,pass),row=reports[pass].reports.find(r=>r.route===route),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});assert.deepEqual(receipt,row.packageSetReceipt);assert.equal(result.receiptSha256,row.retainedPackageSet.receiptSha256);const facts={};
		for(const host of fieldHosts)
{const reviewed=reports[pass].reports.find(r=>r.route==="reviewed-"+selected.mode).componentReceipts[host].sourceIdentity;facts[host]=await inspectOwnedFieldArchive(dir,receipt.packages.find(p=>p.target===fieldTargets[host]),host,selected,inputs.routes[route],row,reviewed);}
		assert.deepEqual(facts,old.packages[route]);opened[pass]=facts;rows[pass]=row;paths.push(...row.retainedPackageSet.files.map(p=>pass+"/"+p));
		if(pass==="first")await cp(dir,join(out,"handoff"),{recursive: true,errorOnExist: true,force: false});
}assert.deepEqual(await nativeArtifactPaths(root),paths.sort());assert.deepEqual(opened.first,opened.second);
});
for(const host of fieldHosts)
{const source=inputs.routes[route].callers[host],bytes=git("show",product+":"+source.path);assert.equal(sha256(bytes),source.sha256);await writeFile(join(out,"caller."+{python: "py",ruby: "rb",rust: "rs"}[host]),bytes,{flag: "wx"});}
const dependencySource=process.env.LEAN_BRIDGE_OWNED_FIELD_VENDOR;if(dependencySource)
{const data=await readFile(dependencySource);assert.equal(sha256(data),rows.first.dependencies.sha256);await mkdir(join(out,"vendor"));await copyFile(dependencySource,join(out,"vendor",rows.first.dependencies.archive));await writeFile(join(out,"vendor/dependencies.json"),canonicalJson(rows.first.dependencies),{flag: "wx"});}
const wheel=process.env.LEAN_BRIDGE_OWNED_FIELD_WHEEL;if(wheel)
{assert.equal(sha256(await readFile(wheel)),"481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8");await copyFile(wheel,join(out,"typing_extensions-4.16.0-py3-none-any.whl"));}
const record={product,route,authority: inputs.routes[route],receipt: rows.first.retainedPackageSet.receiptSha256,dependencies: rows.first.dependencies,opened: opened.first,rows,origin: {...old.hosted,log: old.log,comparison: old.comparison}};
await writeFile(join(out,"origin.json"),canonicalJson(record),{flag: "wx"});console.log("Authenticated original portable Claim package set",route,record.receipt);
