/** @file Exercise the admission boundary using the original, independently replayed callback releases. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkedReceiptPins,inventoryCheckedPositions} from "../scripts/lib/successor-npm-checked-inventory.mjs";

const read=name=>{
	const path="docs/evidence/successor-c601940/"+name;
	try
	{return readFileSync(new URL("../"+path,import.meta.url));}
	catch(err)
	{if(err.code!=="ENOENT")throw err;return execFileSync("git",["show","HEAD:"+path],{maxBuffer: 4<<20});}
};
test("admit 60 checked callback directions only from the released packages and observable erased-key evidence",()=>{
	const source=read("npm-corpus-hosted.json");assert.equal(sha256(source),"8282b47c2eff1d3bf537c7742fee95eaf0eef74ce347ad6004428a23646cd2cc");
	const corpus=JSON.parse(source),all=[];
	for(const [suite,[pin]] of Object.entries(checkedReceiptPins))
	{
		const bytes=read("npm-"+suite+"-hosted.json");assert.equal(sha256(bytes),pin);const r=JSON.parse(bytes);
		all.push(...inventoryCheckedPositions(suite,r,corpus));
		for(const change of [
			v=>{v.hosted.upload++;}
			, v=>{v.named.routes[0].facts.runtime="a".repeat(64);}
			, v=>{v.named.routes[1].clients.profiles["node-typescript"].relocated=false;}
			, v=>{v.named.routes[1].clients.profiles["browser-worker"].browser.executions[0].observation.realm="window";}
			, v=>{if(suite==="callback-checked-record")v.named.routes[0].proof.typescript.result.argument.push("ordered");else v.named.routes[0].clients.profiles["node-typescript"].result.badReply=false;}
		]){
			const bad=structuredClone(r);change(bad);assert.throws(()=>inventoryCheckedPositions(suite,bad,corpus));
		}
	}
	assert.equal(new Set(all).size,60);assert.ok(all.every(id=>/\/callback-(parameter|result)$/u.test(id)));
});
