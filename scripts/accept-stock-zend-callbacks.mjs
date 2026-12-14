/** @file Retain installed callback acceptance only after the hosted job terminates successfully and all original/repaired archives and executions independently requalify. */
import assert from "node:assert/strict";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {stockCallbackHost,fetchStockCallbackHost,checkCallbackCompilerTap,reopenStockCallbackPackets} from "./lib/stock-zend-callback-hosted.mjs";
import {checkStockCallbackSuite} from "./lib/stock-zend-callback-evidence.mjs";
const [destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const origin=fetchStockCallbackHost(),a=origin.uploads.receipt,out=resolve(destination),data=await withBoundedCandidateArchive(a,null,128,async root=>{
	checkCallbackCompilerTap(await readFile(join(root,"compiler-tests.tap")));const handoffs=await reopenStockCallbackPackets(root),summaries={},keys=[],roots=new Set();for(const suite of ["fin","subtype"])
	{
		const raw=await readFile(join(root,suite+".json")),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),origin.comparison[suite]);keys.push(...checkStockCallbackSuite(r,suite,new Set(keys),roots));for(const mode of ["control","repair"])for(const [route,row]of Object.entries(r[mode].routes))
		{
			const author=route==="ordinary-source"?"ordinary":"reviewed",actual=await readFile(join(root,[suite,author,mode].join("-")+".json"));assert.equal(actual.toString(),canonicalJson(row.execution));
		}summaries[suite]=raw;
	}assert.equal(roots.size,16);assert.equal(keys.length,10);return {summaries,keys,handoffs};
});const verification={schemaVersion: 1,scope: "authenticated-stock-php-wasm-callback-continuation",verifier: stockCallbackHost.verifier,hosted: origin.hosted,log: origin.log,upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest},receipts: origin.comparison,keys: data.keys,handoffs: data.handoffs};await mkdir(out);for(const suite of ["fin","subtype"])await writeFile(join(out,"zend-callback-"+suite+"-installs.json"),data.summaries[suite],{flag: "wx"});await writeFile(join(out,"zend-callback-verification.json"),canonicalJson(verification),{flag: "wx"});console.log("Verified complete installed callback continuation "+sha256(canonicalJson(verification)));
