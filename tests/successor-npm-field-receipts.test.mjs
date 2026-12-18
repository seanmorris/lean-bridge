/** @file Recalculate the installed positions from the original compact records, including semantic refusal controls. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {fieldReceiptPins,inventoryFieldPositions} from "../scripts/lib/successor-npm-field-inventory.mjs";

const bytes=name=>{
	const path="docs/evidence/successor-c601940/"+name+"-hosted.json";
	try
	{return readFileSync(new URL("../"+path,import.meta.url));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+path],{maxBuffer: 8<<20});}
};
test("five separately selected uploads exercise 70 distinct installed field positions with the corpus runtime",()=>{
	const ids=[],corpus=JSON.parse(bytes("npm-corpus"));
	for(const [suite,[digest]] of Object.entries(fieldReceiptPins))
	{
		const raw=bytes("npm-"+suite+"-fields");assert.equal(sha256(raw),digest);
		ids.push(...inventoryFieldPositions(suite,JSON.parse(raw),corpus));
	}
	assert.equal(ids.length,70);assert.equal(new Set(ids).size,70);
});
test("a green compound build cannot supply a different suite, browser, runtime dependency, or missing public call",()=>{
	const r=JSON.parse(bytes("npm-compounds-fields")),corpus=JSON.parse(bytes("npm-corpus"));
	assert.throws(()=>inventoryFieldPositions("lists",r,corpus));
	for(const alter of [
		b=>{b.hosted.upload=fieldReceiptPins.lists[1];}
		, (b,p)=>{p["browser-worker"].browser.executions=p["browser-worker"].browser.executions.filter(e=>e.engine!=="firefox");}
		, (b,p)=>{p["browser-javascript"].phases.pop();}
		, (b,p)=>{p["browser-react"].resolved.direct.scheduler=p["browser-react"].resolved.packages.scheduler.version;}
		, (b,p)=>{p["node-typescript"].result[0].recovered=false;}
		, (b,p)=>{p["node-javascript"].resolved.direct["@lean-bridge/runtime"]="*";}
		, b=>{b.checked.rows[1].facts.runtime=b.checked.rows[1].facts.component;}
	]) {
		const bad=structuredClone(r);alter(bad,bad.checked.calls["reviewed-ir"].profiles);assert.throws(()=>inventoryFieldPositions("compounds",bad,corpus));
	}
});
