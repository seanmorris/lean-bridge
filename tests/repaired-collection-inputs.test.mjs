/** @file Check the repaired producer's Lean sources and public callers against independent earlier uploads. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkCollectionInputs} from "../scripts/lib/repaired-collection-inputs.mjs";
import {collectionReceiptPins,successorCollectionPositions} from "../scripts/lib/successor-collection-receipts.mjs";
for(const [host,[expected]] of Object.entries(collectionReceiptPins))
	test(host+" collection inputs match both authenticated author routes and the public caller",()=>{
		const raw=readFileSync(new URL("../docs/evidence/successor-c601940/"+host+"-collections-hosted.json",import.meta.url));
		assert.equal(sha256(raw),expected);const r=JSON.parse(raw);assert.equal(successorCollectionPositions(host,r).length,42);
		const facts={test: r.test,caller: r.caller,trees: r.routes.map(x=>x.sourceTree)};
		checkCollectionInputs(host,facts);
		assert.throws(()=>checkCollectionInputs(host,{...facts,trees: [...facts.trees].reverse()}));
		assert.throws(()=>checkCollectionInputs(host,{...facts,caller: r.test}));
		assert.throws(()=>checkCollectionInputs(host,{...facts,test: r.caller}));
		assert.throws(()=>checkCollectionInputs(host==="dotnet"?"rust":"dotnet",facts));
	});
