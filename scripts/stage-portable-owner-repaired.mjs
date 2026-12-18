/** @file Join authenticated repaired compiler captures to a closed portable Claim handoff before independent execution. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,cp,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {fieldHosts,fieldRoutes,fieldTargets,checkPortableOwnedObservation} from "./lib/candidate-portable-owned-fields.mjs";
import {portableOwnedFieldKeys} from "./lib/candidate-portable-owned-field-cells.mjs";
import {inspectOwnedFieldArchive} from "./lib/candidate-portable-owned-field-archive.mjs";
import {checkPortableOwnerCapture} from "./lib/repaired-portable-owner-builds.mjs";
const [checkout,route,destination,...extra]=process.argv.slice(2);assert.ok(fieldRoutes.includes(route)&&destination&&!extra.length);
const cwd=await realpath(checkout),out=resolve(destination),repo=fileURLToPath(new URL("../",import.meta.url)),git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const raw=await readFile(join(repo,"docs/evidence/candidate-226b7fe8/portable-owned-fields.json"));assert.equal(sha256(raw),"f57841e32c4f411a9b0e98e3ccb25f2cfa10b31f252ba501c8b2b4eddc53ef90");const old=JSON.parse(raw);assert.equal(portableOwnedFieldKeys(old).length,10);
const inputs=JSON.parse(execFileSync(process.execPath,[join(repo,"scripts/run-candidate-portable-owned-fields.mjs"),cwd,"--preflight","--repair"],{cwd}));assert.deepEqual(inputs,old.inputs);
const load=p=>import(pathToFileURL(join(cwd,p))),{ownedCheckedRecordLanguageSelection: select}=await load("tests/helpers/owned-checked-record-language-fixture.mjs"),{parseOwnedCheckedRecordTap}=await load("tests/helpers/owned-checked-record-hosted-output.mjs"),selected=select(route,fieldHosts),hash=v=>sha256(canonicalJson(v));
const lane={artifactProduct: product,artifactStem: "portable-owned-field-builds",tag: "repaired-portable-owned-fields",run: 49221485344,job: 151423892221,verifier: "76249e3fb01531ce0367d1890fbef88dbfcf50fd",workflow: "repaired-portable-owned-fields.yml",title: "Verify repaired Claim fields in wheel, gem and crate",setup: ["Check out the verifier","Check out the immutable candidate","Check the exact inputs and install pinned Lean and Rust","Select pinned downstream tools","Prepare the locked Python support wheel"],execution: "Exercise the candidate's installed field consumers twice"};
const origin=namedCandidateUploads(lane,["control",...fieldRoutes],k=>"Retain "+k+" owned-field evidence",{maxArchiveMiB: 384});const roots=new Set(),captures={},reports={};await mkdir(out);
const comparison=await withBoundedCandidateArchive(origin.uploads.control,null,16,async root=>{
	const paths=["comparison.json","vendor/rust-dependencies.tar.gz"],c=JSON.parse(await readFile(join(root,"comparison.json")));assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.inputs],[1,product,lane.verifier,inputs]);assert.deepEqual(c.trials.map(t=>[t.pass,t.python]),[["first","3.11.18"],["second","3.12.16"]]);assert.deepEqual(c.trials[0].cases,c.trials[1].cases);
	for(const [i,pass] of ["first","second"].entries())
{
		const reportBytes=await readFile(join(root,pass,"report.json")),tap=await readFile(join(root,pass,"run.tap")),instrumentation=JSON.parse(await readFile(join(root,pass,"instrumentation.json")));assert.equal(sha256(reportBytes),c.trials[i].report);assert.equal(sha256(tap),c.trials[i].tap);assert.equal(instrumentation.source,inputs.entry);for(const h of [instrumentation.instrumented,instrumentation.wrapper])assert.match(h,/^[a-f0-9]{64}$/u);
		paths.push(pass+"/report.json",pass+"/run.tap",pass+"/instrumentation.json");const parsed=parseOwnedCheckedRecordTap(tap.toString());assert.deepEqual(parsed.tests,["owned checked-record language generators preserve the exact API modes","owned checked-record language consumers and recurring workflow stay registered",...fieldRoutes.map(r=>"installed "+r+" owned checked records execute through selected language archives")]);
		const report=JSON.parse(reportBytes);reports[pass]=report;assert.deepEqual(report.reports.map(r=>r.route),fieldRoutes);captures[pass]={};
		for(const api of fieldRoutes)
{const row=report.reports.find(r=>r.route===api),prefix=pass+"/captures/"+api,capture=JSON.parse(await readFile(join(root,prefix,"capture.json"))),data=JSON.parse(await readFile(join(root,prefix,"data.json")));checkPortableOwnerCapture(capture,data,roots);assert.deepEqual([capture.route,capture.pass],[api,pass]);assert.deepEqual(c.captures[pass][api],{capture: hash(capture),data: hash(data)});assert.deepEqual(data.receipt,row.packageSetReceipt);assert.deepEqual(data.dependencies,row.dependencies);paths.push(prefix+"/capture.json",prefix+"/data.json");
			for(const host of fieldHosts)
{assert.deepEqual(row.componentReceipts[host],data.component);checkPortableOwnedObservation(row,host,api.endsWith("-full"),i?"3.12.16":"3.11.18");}captures[pass][api]={capture,data};
			assert.equal(c.trials[i].cases[api].receipt,hash(data.receipt));assert.equal(c.trials[i].cases[api].tree,capture.tree);assert.equal(c.trials[i].cases[api].binding,data.model.bindingIrSha256);
}
}
	assert.equal(roots.size,16);for(const api of fieldRoutes)assert.deepEqual(captures.first[api].data,captures.second[api].data);assert.deepEqual(await nativeArtifactPaths(root),paths.sort());
	const expected=["first: exercising four clean owned-field package sets","first verified owned fields "+hash(c.trials[0].cases),"second: exercising four clean owned-field package sets","second verified owned fields "+hash(c.trials[1].cases),"Verified installed portable owned fields "+hash(c)];assert.deepEqual(origin.events.filter(s=>/^(first|second)(: exercising four clean owned-field package sets| verified owned fields )|^Verified installed portable owned fields /u.test(s)),expected);
	const vendor=await readFile(join(root,"vendor/rust-dependencies.tar.gz"));assert.equal(sha256(vendor),captures.first[route].data.dependencies.sha256);await mkdir(join(out,"vendor"));await copyFile(join(root,"vendor/rust-dependencies.tar.gz"),join(out,"vendor/rust-dependencies.tar.gz"));await writeFile(join(out,"vendor/dependencies.json"),canonicalJson(captures.first[route].data.dependencies),{flag: "wx"});return c;
});
const opened=await withBoundedCandidateArchive(origin.uploads[route],null,384,async root=>{
	assert.deepEqual(await nativeArtifactPaths(root),(await nativeArtifactPaths(join(root,"first"))).map(p=>"first/"+p));
	const dir=join(root,"first"),row=reports.first.reports.find(r=>r.route===route),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});assert.deepEqual(receipt,captures.first[route].data.receipt);assert.equal(result.receiptSha256,row.retainedPackageSet.receiptSha256);assert.deepEqual(await nativeArtifactPaths(dir),row.retainedPackageSet.files);
	const facts={};for(const host of fieldHosts)
{const reviewed=captures.first["reviewed-"+selected.mode].data.model.sourceIdentity;facts[host]=await inspectOwnedFieldArchive(dir,receipt.packages.find(p=>p.target===fieldTargets[host]),host,selected,inputs.routes[route],row,reviewed);}assert.deepEqual(facts,old.packages[route]);await cp(dir,join(out,"handoff"),{recursive: true,errorOnExist: true,force: false});return facts;
});
for(const host of fieldHosts)
{const source=inputs.routes[route].callers[host],bytes=git("show",product+":"+source.path);assert.equal(sha256(bytes),source.sha256);await writeFile(join(out,"caller."+{python: "py",ruby: "rb",rust: "rs"}[host]),bytes,{flag: "wx"});}
const wheel=process.env.LEAN_BRIDGE_OWNED_FIELD_WHEEL;if(wheel)
{assert.equal(sha256(await readFile(wheel)),"481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8");await copyFile(wheel,join(out,"typing_extensions-4.16.0-py3-none-any.whl"));}
const record={product,route,authority: inputs.routes[route],receipt: captures.first[route].capture.receipt,dependencies: captures.first[route].data.dependencies,opened,rows: Object.fromEntries(["first","second"].map(pass=>[pass,reports[pass].reports.find(r=>r.route===route)])),captures: [captures.first[route],captures.second[route]],origin: {hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: origin.pins},log: sha256(origin.log),comparison: hash(comparison),control: comparison}};
await writeFile(join(out,"origin.json"),canonicalJson(record),{flag: "wx"});console.log("Authenticated repaired portable Claim package set",route,record.receipt);
