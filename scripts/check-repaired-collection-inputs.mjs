/** @file Recreate both authors from the repaired product and check the original collection caller before CI compilation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {collectionHosts} from "./lib/candidate-installed-collections.mjs";
import {installedFieldWitness} from "./lib/candidate-installed-fields-replay.mjs";
import {checkCollectionInputs} from "./lib/repaired-collection-inputs.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [product,host,...extra]=process.argv.slice(2);assert.ok(Object.hasOwn(collectionHosts,host)&&!extra.length);
const cwd=await realpath(product),git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const load=p=>import(pathToFileURL(join(cwd,p)).href),{collectionReviewedIr,collectionSignatures,writeCollectionProject}=await load("tests/helpers/collection-fixture.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const blob=async path=>{const b=git("show",workshopPackageProduct+":"+path);assert.deepEqual(await readFile(join(cwd,path)),b);return b;};
const ext={dotnet: "cs",rust: "rs",ruby: "rb",python: "py"},test=sha256(await blob("tests/"+host+"-collections.test.mjs")),caller=installedFieldWitness(host,await blob("tests/fixtures/collection-consumers/"+host+"."+ext[host]));
const [target,name]=collectionHosts[host],trees=[];
const root=await mkdtemp(join(tmpdir(),"collection-author-control-"));
try
{
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const p=join(root,route);await writeCollectionProject(p);
		await writeFile(join(p,"lean-bridge.exports.json"),canonicalJson({schemaVersion: 1,modules: ["Collections"],targets: {[target]: {name,version: "1.0.0"}},...route==="ordinary-source"?{exports: collectionSignatures.map(x=>x.name)}:{}}),{flag: "wx"});
		if(route==="reviewed-ir")await writeFile(join(p,"reviewed.binding-ir.json"),canonicalJson(collectionReviewedIr()),{flag: "wx"});
		trees.push((await inspectLeanProject(p)).sourceTreeSha256);
	}
}
finally
{await rm(root,{recursive: true});}
console.log(host+" repaired collection inputs "+checkCollectionInputs(host,{test,caller,trees}));
