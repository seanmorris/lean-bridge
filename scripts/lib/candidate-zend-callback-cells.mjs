/** @file Admit the eight callback positions together only after the four producer uploads were independently installed. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackFinPhpWasmReview,callbackFinPhpWasmSettings} from "../../tests/helpers/callback-fin-php-wasm-fixture.mjs";
import {callbackSubtypePhpWasmSettings} from "../../tests/helpers/callback-subtype-php-wasm-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {independentSubtypeReview,reviewPath} from "./candidate-independent-subtype.mjs";
import {zendCallbackBoundary} from "./candidate-zend-callback-clients.mjs";
import {zendCallbackReceiptKeys} from "./candidate-zend-callback-receipt.mjs";

const root=new URL("../../",import.meta.url),host="php-wasm",suites=["fin","subtype"];
const comparison="c222611bdbae6c0a8840b7d140b9e181415bc435894f0498e793ad3abce73f21";
const fixture=f=>readFileSync(new URL("tests/fixtures/"+f,root));
/**
 * Reconstruct the independently reviewed Subtype input for the callback suite.
 */
function subtypeReview()
{
	let raw;
	try
	{raw=readFileSync(new URL(reviewPath,root));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;raw=execFileSync("git",["show",corpusCandidate+":"+reviewPath],{cwd: root});}
	return independentSubtypeReview(raw);
}
/**
 * Verify installed callback directions against the selected PHP-Wasm suite.
 *
 * @param r - Recorded package and application evidence for checked PHP-Wasm callback positions.
 * @param suite - Callback suite under review.
 */
export function verifyZendCallbackSuite(r,suite)
{
	assert.ok(suites.includes(suite));const fin=suite==="fin";
	const app=fin?"reviewed-callback-fin-consumers":"callback-subtype-consumers";
	return zendCallbackReceiptKeys(r,suite,{sources: r.routes["ordinary-source"].group.sources
		, client: {[host]: fixture(app+"/php-wasm.php")}
		, bounds: {[host]: zendCallbackBoundary(suite,fixture("php-wasm-callback-entry/callback-"+suite+".php"))}
		, review: fin?callbackFinPhpWasmReview():subtypeReview()
		, settings: {[host]: fin?callbackFinPhpWasmSettings:callbackSubtypePhpWasmSettings}});
}
/**
 * Read a canonical callback receipt and check its digest before use.
 *
 * @param read - Read the original receipt bytes by name.
 * @param name - Name of the retained receipt.
 * @param digest - Required SHA-256 of the receipt.
 */
function receipt(read,name,digest)
{
	const bytes=read(name),r=JSON.parse(bytes);assert.equal(sha256(bytes),digest,name);assert.equal(bytes.toString(),canonicalJson(r));return r;
}
/**
 * Register verified positions for checked PHP-Wasm callback positions.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addZendCallbackCells(exact,ledger,read)
{
	const pin=ledger.zendRefinedCallbacks;if(!pin)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(pin.sha256,comparison);assert.equal(pin.voComment,6369);
	const v=receipt(read,"zend-callback-reinstall",comparison);
	assert.deepEqual([v.run,v.job,v.attempt,v.artifact,v.bytes,v.digest,v.log],
		[48428519319,148748524074,1,16347665233,826263,"sha256:f71663f12e19713efdaa9065f4ccfb1b9c291ed03f4879b571822796449ebbcf","60d6d841d4bca4d4fd2db2414c80a546992e01d12ec400840a4c7ba6291082ff"]);
	const keys=[],records=[],uploads=[];
	for(const suite of suites)
	{
		const name="zend-callback-"+suite,r=receipt(read,name,v.receipts[suite]);
		assert.equal(r.log,"28181073a2bc8fa7a7d2577e73130fa27c994c8531c8a3b2ac89d70143332fcf");
		uploads.push(...Object.values(r.hosted.uploads).map(a=>a.id));
		for(const k of verifyZendCallbackSuite(r,suite))
		{keys.push(k);records.push([k,{evidence: name,voComment: pin.voComment}]);}
	}
	assert.deepEqual(uploads,[16342339996,16344905955,16344119211,16344184172]);
	assert.deepEqual(keys,v.keys);assert.equal(new Set(keys).size,8);
	for(const k of keys)assert.ok(!exact.has(k),k);
	for(const [k,e] of records)exact.set(k,e);return keys.length;
}
