/** @file Build and verify one PHP-Wasm iterator handoff; confers no installed-consumer credit. */
import assert from "node:assert/strict";
import {readFile, realpath} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {stageZendPulls} from "./lib/candidate-zend-pulls-project.mjs";
import {checkPullsReview,pullsSource} from "./lib/candidate-zend-pulls-check.mjs";

const [checkout,workspace,route,revision,...extra] = process.argv.slice(2);
assert.ok(checkout && workspace && !extra.length && ["ordinary-source","reviewed-ir"].includes(route));
const cwd = await realpath(checkout), root = await realpath(workspace);
const project = join(root,"project"), out = join(root,"release");
const review = route==="reviewed-ir" ? await readFile(new URL("../tests/fixtures/candidate-zend-pulls/public.binding-ir.json",import.meta.url)) : null;
if(review) checkPullsReview(review);
await stageZendPulls(cwd,project,review,revision);
process.chdir(cwd);
const load = path => import(pathToFileURL(join(cwd,path)));
const {buildCanonicalProject} = await load("src/build/canonical-build.mjs");
const {readVerifiedPackageSetReceipt} = await load("src/release/package-set-receipt.mjs");
await buildCanonicalProject({projectRoot: project,outputRoot: out,targets: ["php-wasm"],cache: {policy: "off",directory: null}})
	.catch(e=>{console.error(e.details);throw e;});
const api = JSON.parse(await readFile(join(out,"php-wasm/component/io/binding-ir.json")));
assert.deepEqual(api.declarations.filter(d=>d.resultMode==="iterator").map(d=>d.source.declaration).sort(),
	["Pulls.checked","Pulls.replies","Pulls.sequence","Pulls.units"]);
if(review) assert.deepEqual(api,JSON.parse(review));
const {receipt,result} = await readVerifiedPackageSetReceipt({receiptPath: join(out,"package-set-receipt.json")});
assert.deepEqual(receipt.profiles.map(p=>p.id),["php-wasm-sync-io-v1"]);
assert.equal(receipt.packages.length,3);
assert.equal(receipt.source.treeSha256,pullsSource[route]);
console.log(route,"verified package set:",result.receiptSha256);
