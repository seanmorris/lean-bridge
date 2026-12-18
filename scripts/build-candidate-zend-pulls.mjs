/** @file Build and verify one PHP-Wasm iterator handoff; confers no installed-consumer credit. */
import assert from "node:assert/strict";
import {readFile, realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {stageZendPulls} from "./lib/candidate-zend-pulls-project.mjs";
import {checkPullsReview,pullsSource} from "./lib/candidate-zend-pulls-check.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,workspace,route,revision,...extra] = process.argv.slice(2),repair=revision===workshopPackageProduct;
assert.ok(checkout && workspace && (repair?extra.length===1&&["a","b"].includes(extra[0]):!extra.length) && ["ordinary-source","reviewed-ir"].includes(route));
const cwd = await realpath(checkout), root = await realpath(workspace);
const project = join(root,"project"), out = join(root,"release");
const review = route==="reviewed-ir" ? await readFile(new URL("../tests/fixtures/candidate-zend-pulls/public.binding-ir.json",import.meta.url)) : null;
if(review) checkPullsReview(review);
await stageZendPulls(cwd,project,review,revision);
process.chdir(cwd);
const load = path => import(pathToFileURL(join(cwd,path)));
const {buildCanonicalProject} = await load("src/build/canonical-build.mjs");
const {readVerifiedPackageSetReceipt} = await load("src/release/package-set-receipt.mjs");
const options={projectRoot: project,outputRoot: out,targets: ["php-wasm"],cache: {policy: "off",directory: null}};
const built=await buildCanonicalProject(options)
	.catch(e=>{console.error(e.details);throw e;});
const api = JSON.parse(await readFile(join(out,"php-wasm/component/io/binding-ir.json")));
assert.deepEqual(api.declarations.filter(d=>d.resultMode==="iterator").map(d=>d.source.declaration).sort(),
	["Pulls.checked","Pulls.replies","Pulls.sequence","Pulls.units"]);
if(review) assert.deepEqual(api,JSON.parse(review));
const {receipt,result} = await readVerifiedPackageSetReceipt({receiptPath: join(out,"package-set-receipt.json")});
assert.deepEqual(receipt.profiles.map(p=>p.id),["php-wasm-sync-io-v1"]);
assert.equal(receipt.packages.length,3);
assert.equal(receipt.source.treeSha256,pullsSource[route]);
if(repair)
{
	assert.deepEqual([built.output,built.targets,built.source.treeSha256,built.bindingIrSha256],[await realpath(out),options.targets,receipt.source.treeSha256,receipt.profiles[0].bindingIrSha256]);
	const archives=Object.fromEntries(receipt.packages.map(p=>{assert.equal(p.artifacts.length,1);return [p.role,p.artifacts[0].sha256];}));
	assert.deepEqual(archives,Object.fromEntries(built.packages.map(p=>[p.role,p.sha256])));
	const capture={
		product: revision
		, pass: extra[0]
		, route
		, author: sha256(await realpath(project))
		, output: sha256(built.output)
		, targets: built.targets
		, cache: options.cache
		, config: sha256(await readFile(join(project,"lean-bridge.exports.json")))
		, review: review?sha256(await readFile(join(project,"public.binding-ir.json"))):null
		, tree: built.source.treeSha256
		, profile: built.profile
		, binding: built.bindingIrSha256
		, packageSet: result.receiptSha256
		, archives};
	await writeFile(join(root,"build-capture.json"),canonicalJson(capture),{flag: "wx"});
}
console.log(route,"verified package set:",result.receiptSha256);
