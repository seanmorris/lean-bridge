/** @file Verify each uploaded route, with stock downstream restores after the author's process has exited. */
import assert from "node:assert/strict";
import {cp,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {composerSignatureHistory,inspectRepairedComposerSignatures} from "./lib/repaired-composer-signature-builds.mjs";
import {repairedComposerSignatureOrigin,repairedComposerSignatureVerifier} from "./lib/repaired-composer-signature-origin.mjs";
import {stockComposerSignatureRoute} from "./lib/stock-composer-signature-callers.mjs";
const [checkout,suite,run,job,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const cwd=await realpath(checkout),history=await composerSignatureHistory(),origin=repairedComposerSignatureOrigin(suite,Number(run),Number(job));
const root=await mkdtemp(join(tmpdir(),"lb-php-signature-handoffs-"));
try
{
	for(const [route,a] of Object.entries(origin.uploads))await withBoundedCandidateArchive(a,null,140,p=>cp(p,join(root,route),{recursive: true,errorOnExist: true,force: false}));
	const builds=await inspectRepairedComposerSignatures(cwd,suite,root,repairedComposerSignatureVerifier);assert.equal(sha256(canonicalJson(builds)),origin.check);
	assert.equal(sha256(canonicalJson(Object.fromEntries(builds.rows.map(r=>[r.route,r.group])))),origin.groups);
	const installs=[];
	for(const r of builds.rows)
	{
		assert.deepEqual(r.trials.map(t=>t.semantic),origin.trials[r.route]);
		installs.push(await stockComposerSignatureRoute(workshopPackageProduct,suite,r.route,join(root,r.route,"handoff"),history.suites[suite][r.route]));
		console.log("Reinstalled and relocated repaired Composer",suite,r.route);
	}
	const raw=canonicalJson({scope: "stock-repaired-composer-signatures",suite,builds,installs,comparison: origin.check,groups: origin.groups,hosted: origin.hosted});
	await writeFile(out,raw,{flag: "wx"});console.log(suite,sha256(raw));
}finally
{await rm(root,{recursive: true,force: true});}
