/** @file Reject drift in both PHP-Wasm iterator authors before provisioning the SDK. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {checkPullsReview,pullsSource} from "./lib/candidate-zend-pulls-check.mjs";
import {priorPullsProduct,pullsProduct,stageZendPulls} from "./lib/candidate-zend-pulls-project.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,revision,...extra]=process.argv.slice(2);
assert.ok(checkout&&!extra.length&&[priorPullsProduct,pullsProduct,workshopPackageProduct].includes(revision));
const cwd=await realpath(checkout),review=await readFile(new URL("../tests/fixtures/candidate-zend-pulls/public.binding-ir.json",import.meta.url));
checkPullsReview(review);
const root=await mkdtemp(join(tmpdir(),"lb-php-wasm-iterator-authors-"));
try
{
	for(const [route,digest] of Object.entries(pullsSource))
	{
		const dir=join(root,route);await stageZendPulls(cwd,dir,route==="reviewed-ir"?review:null,revision);
		const {inspectLeanProject}=await import(pathToFileURL(join(cwd,"src/analyze/lean-project.mjs")));
		assert.equal((await inspectLeanProject(dir)).sourceTreeSha256,digest,route);console.log(route,digest);
	}
}
finally
{await rm(root,{recursive: true});}
