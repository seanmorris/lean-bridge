/** @file Real wasm32 PHP Fin contracts in Node and Chromium, independently of the native PHP lane. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkDirectFinDeclarations,directFinContract,directFinInputs,readDirectFinScript} from "./candidate-direct-fin.mjs";
import {portableFinReview,portableFinOutput} from "./candidate-direct-fin-portable.mjs";
import {phpFinOriginal,strictFinPhp} from "./candidate-php-direct-fin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {signatureSourceChange} from "./repaired-zend-signature-build.mjs";
const host="php-wasm",hash=x=>sha256(canonicalJson(x));
export const zendFinSettings={[host]: {npm: {name: "lean-bridge-native-fin-wasm",version: "1.0.0"},composer: {name: "lean-bridge-native-fin/wasm",version: "1.0.0"}}},zendFinHosts={[host]: {target: host}};
export const zendFinOriginal="6985560358f35b451ae02655e724f1966b9e3b44622e8d6f38dfe47e731b6447",zendFinBoundary="276ea04ab769177c68d657effab9d897397751afa0943d314e60f39f024eeae2";
export const zendFinSources="84b05411e30cabd52b7c0a18dbc11929e27b81a0ae6ed585f53a8ea851b2708b";
/**
 * Record the PHP-Wasm Fin sources used by the repaired release.
 *
 * @param sources - Source identities for the downstream application.
 */
export function repairedZendFinSources(sources)
{
	const [helper,old,current]=signatureSourceChange,extra="tests/helpers/pkg-config-arguments.mjs";
	assert.equal(sources[helper],current);assert.equal(sources[extra],"ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0");
	const previous={...sources,[helper]: old};delete previous[extra];assert.equal(hash(previous),zendFinSources);return hash(sources);
}
export const zendFinTrees={"ordinary-source": "c3a449f83e192af733c56662b2b1bc83ae8e35e62215c97dbb25a25c309fde06","reviewed-ir": "0c4819fef556df8333627bf4c139e6a5f17b46ee552b267b998447c0615e4009"};
export const zendFinExports=["impossible","only","mirror","twice","succHuge","wrap","label"].map(s=>"NativeFin."+s);
export const zendFinTuples=["node/embedded","node/composer","chromium/bundled"].flatMap(k=>["startup","lazy"].flatMap(l=>["weak","strict"].map(m=>[k,l,m].join("/")))).sort();
/**
 * Select the package request for a Fin deployment.
 *
 * @param arrangement - Selected package installation layout.
 */
export function zendFinRequest(arrangement)
{
	assert.ok(["embedded","composer"].includes(arrangement));
	return JSON.stringify({module: "LeanNativeFin",operations: {probe: "mirror"},autoload: arrangement==="composer"?"vendor/autoload.php":"vendor/lean-bridge-native-fin/wasm/bootstrap.php"})+"\n";
}
/**
 * Validate results for each PHP-Wasm installation arrangement.
 *
 * @param which - Deployment arrangement under review.
 * @param executions - Recorded downstream application runs.
 */
export function checkZendFinExecutions(which,executions)
{
	assert.ok(["original","boundary"].includes(which));assert.deepEqual(executions.map(e=>e.at).sort(),zendFinTuples);
	for(const e of executions)assert.deepEqual(e.observation,{checks: which==="original"?2028:14,word_bits: 32,php: "8.4.1",...which==="boundary"?{boundary: portableFinOutput}:{}});
}
/**
 * Stage the PHP-Wasm Fin author project.
 *
 * @param root - Root directory for this isolated replay.
 * @param c - Recorded application or producer evidence.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export async function prepareZendFinAuthor(root,c,route)
{
	const cfg=route==="reviewed-ir"?c:{...c,exports: zendFinExports};await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg));return cfg;
}
/**
 * Read the immutable PHP-Wasm Fin inputs.
 *
 * @param checkout - Path to the immutable producer checkout.
 * @param product - Immutable product revision under test.
 */
export async function zendDirectFinInputs(checkout,product=corpusCandidate)
{
	assert.ok(product===corpusCandidate||product===workshopPackageProduct);
	const {load,sources}=await directFinInputs(checkout,product===workshopPackageProduct),{phpWasmDirectScalar: s}=await load("tests/helpers/php-wasm-fin-direct-fixtures.mjs");
	assert.deepEqual(s.settings,zendFinSettings[host]);assert.deepEqual(s.refinements,directFinContract);assert.deepEqual(Object.keys(s.refinements),zendFinExports);
	const review=s.review();assert.equal(hash(review),portableFinReview);checkDirectFinDeclarations(review);
	const paths=[s.consumer,"tests/php-fin.test.mjs","tests/helpers/reviewed-scalar-host-fixture.mjs","tests/helpers/php-wasm-fin-direct-fixtures.mjs","tests/helpers/php-wasm-fin-direct-tests.mjs","tests/helpers/php-wasm-fin-fixtures.mjs","tests/helpers/type-corpus-php-wasm-install.mjs","tests/helpers/type-corpus-php-wasm-browser.mjs","tests/helpers/type-corpus-php-wasm-evidence.mjs","tests/fixtures/type-corpus/consumers/php-wasm.mjs","src/backends/php/brick-math.source.json"];
	for(const p of paths)sources[p]=sha256(await readFile(join(checkout,p)));
	const source=await readFile(join(checkout,s.consumer)),original=readDirectFinScript("php",await readFile(join(checkout,paths[1]),"utf8"),phpFinOriginal);
	const strip=b=>b.toString().replace("require 'vendor/autoload.php';\n","");assert.equal(strip(source),strip(original));assert.equal(sha256(source),zendFinOriginal);
	const bounds=await readFile(new URL("../../tests/fixtures/candidate-direct-fin/bounds-php-wasm.php",import.meta.url));assert.equal(sha256(bounds),zendFinBoundary);
	return {load,sources,review,client: {[host]: source},bounds: {[host]: bounds}};
}
/**
 * Select the PHP and npm packages for the Fin client.
 *
 * @param packages - Packages supplied to the installed application.
 * @param settings - Target configuration for the selected suite.
 */
export function zendFinArchives(packages,settings=zendFinSettings[host])
{
	assert.deepEqual(packages.map(p=>p.role).sort(),["api","component","runtime"]);const by=Object.fromEntries(packages.map(p=>[p.role,p]));
	assert.deepEqual([by.api.ecosystem,by.component.ecosystem,by.runtime.ecosystem],["composer","npm","npm"]);
	assert.deepEqual([by.api.name,by.component.name,by.runtime.name],[settings.composer.name,settings.npm.name,"@lean-bridge/php-wasm-copied-runtime"]);
	const coord=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version});
	// The frozen receipt writer sorts npm coordinates, not their roles. Keep checking the original order.
	const key=p=>p.ecosystem+":"+p.name.toLowerCase()+"@"+p.version;
	const required=[coord(by.runtime),coord(by.component)].sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0);
	assert.deepEqual(by.api.requires,required);assert.deepEqual(by.component.requires,[coord(by.runtime)]);assert.deepEqual(by.runtime.requires,[]);
	for(const p of packages)
	{assert.equal(p.target,host);assert.equal(p.artifacts.length,1);}return Object.fromEntries(packages.map(p=>[p.role,p.artifacts[0]]));
}
/**
 * Generate the boundary caller in the requested PHP typing mode.
 *
 * @param bytes - Original archive or receipt bytes.
 * @param mode - Install or application mode under test.
 */
export function zendFinBoundarySource(bytes,mode)
{
	assert.equal(sha256(bytes),zendFinBoundary);assert.ok(["weak","strict"].includes(mode));return (mode==="strict"?strictFinPhp(bytes):bytes).toString();
}
/**
 * Check the deployed Fin values and refusals.
 *
 * @param profile - Selected host and toolchain profile.
 * @param client - Downstream application under test.
 */
export function zendDirectFinObserved(profile,client)
{
	assert.equal(profile,host);assert.deepEqual(client.rows.map(v=>[v.id,v.source]),[["original",zendFinOriginal],["boundary",zendFinBoundary]]);
	const observations=client.rows.map(({id,source,record,executions})=>{
		assert.match(record,/^[a-f0-9]{64}$/u);
		checkZendFinExecutions(id,executions);
		return {id,source,executions};
	});return {archives: client.archives,observations};
}
