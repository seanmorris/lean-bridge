/** @file Combine original npm suite receipts after checking their hosted identity and installed calls. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {npmSignatureSuites} from "./lib/successor-npm-signature-origin.mjs";
import {npmSignatureInventory} from "./lib/successor-npm-signature-inventory.mjs";
import {checkSignatureControl,compareSignatureDeliveries,signatureBaseline} from "./lib/repaired-npm-signature-deliveries.mjs";
import {signatureClaims} from "./lib/successor-npm-signature-claims.mjs";
import {signatureReceiptInputs} from "./lib/repaired-npm-signature-inputs.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",control=args[0]==="--controls";if(repair||control)args.shift();
const [dir,out,...extra]=args;assert.ok(dir&&out&&!extra.length,"Expected [--repair | --controls] RECEIPT_DIRECTORY NEW_BUNDLE");
const suites={};for(const suite of npmSignatureSuites)
{
	const raw=await readFile(join(dir,suite+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));suites[suite]=r;
}
let result;
if(repair||control)
{
	const prior=await readFile(new URL("../docs/evidence/successor-c601940/npm-signatures-hosted.json",import.meta.url));assert.equal(sha256(prior),signatureBaseline);
	const earlier=JSON.parse(prior),expected=npmSignatureInventory(earlier.suites),ids=[],jobs=new Set(),logs=new Set(),uploads=new Set();
	for(const [suite,r] of Object.entries(suites))
	{
		assert.equal(r.suite,suite);const old=earlier.suites[suite];assert.equal(r.inputs,signatureReceiptInputs(suite,old));
		if(control)
		{
			checkSignatureControl(r,old);
			uploads.add(r.upload);
		}
		else
		{
			assert.deepEqual(r.deliveries,compareSignatureDeliveries(prior,r));assert.deepEqual(r.positions,signatureClaims(r,true));ids.push(...r.positions);
			jobs.add(r.hosted.run+"/"+r.hosted.job);logs.add(r.log);uploads.add(r.hosted.upload);
		}
	}
	assert.equal(uploads.size,5);
	if(repair)
	{assert.deepEqual([jobs.size,logs.size,ids.length],[1,1,140]);assert.deepEqual(ids.sort(),expected);}
	result={scope: control?"historical-npm-signature-install-controls":"five-suite-repaired-npm-signatures",suites,...repair?{positions: ids}:{}};
}
else result={scope: "successor-installed-npm-signatures",suites,positions: npmSignatureInventory(suites)};
const raw=canonicalJson(result);await writeFile(out,raw,{flag: "wx"});console.log(result.scope+": "+sha256(raw));
