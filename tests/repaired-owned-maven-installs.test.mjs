/** @file Check ownership transfers through installed Maven packages. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {ownedMavenPositions} from "../scripts/lib/candidate-owned-maven-positions.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {checkOwnedMavenInstalls} from "../scripts/lib/repaired-owned-maven-installs.mjs";
import {repairedManagedOwnedPositions} from "../scripts/lib/repaired-managed-owned-inventory.mjs";
const previous=await readFile(new URL("../docs/evidence/candidate-226b7fe8/owned-maven.json",import.meta.url));
test("only the repaired Maven uploads and their own full and result-only installs earn the 20 new cases",async()=>{
	const read=s=>readFile(new URL("../docs/evidence/package-repair-f3376a0/owned-maven"+s+".json",import.meta.url));
	const [control,built,installed]=await Promise.all(["-install-controls","","-installs"].map(read));
	const select=(b,i,existing=new Set())=>repairedManagedOwnedPositions("jvm",previous,control,b,i,existing);
	const ids=select(built,installed);assert.equal(ids.length,20);assert.throws(()=>select(built,installed,new Set(ids)));
	assert.throws(()=>select(previous,installed));assert.throws(()=>select(built,control));
	for(const change of [x=>{delete x.installs[1].clients.kotlin;},x=>{x.installs[0].clients.java=x.installs[1].clients.java;},x=>{x.installs[2].upload++;}])
{
		const copy=JSON.parse(installed);change(copy);assert.throws(()=>select(built,Buffer.from(JSON.stringify(copy))));
}
});
test("original ownership positions cannot be relabeled as repaired Java/Kotlin releases",()=>{
	assert.equal(sha256(previous),"b4ebc5ab8c7086f1cebb96a5e74f0cfcd0c898055e18a97c43d108d777a9f8c9");
	const row=JSON.parse(previous);assert.equal(new Set(ownedMavenPositions(row)).size,20);
	assert.throws(()=>ownedMavenPositions(row,workshopPackageProduct));
	for(const change of [r=>{r.candidate=workshopPackageProduct;},r=>{r.sites.candidate=workshopPackageProduct;},r=>{r.observations[0].producerCommit=workshopPackageProduct;}])
	{const copy=structuredClone(row);change(copy);assert.throws(()=>ownedMavenPositions(copy));}
	assert.throws(()=>checkOwnedMavenInstalls(previous,{scope: "historical-stock-owned-maven",candidate: row.candidate,parent: sha256(previous),installs: []},false));
});
test("both ownership variants resolve by name and run in each language after relocation",async()=>{
	const bytes=await readFile(new URL("../docs/evidence/package-repair-f3376a0/owned-maven-install-controls.json",import.meta.url));
	assert.equal(sha256(bytes),"e5f2177037f00447ea6e6dbbd307cc5342e815a5868756d7841ce9ab0c3dbe85");
	const c=JSON.parse(bytes);checkOwnedMavenInstalls(previous,c,false);assert.throws(()=>checkOwnedMavenInstalls(previous,c,true));
	for(const change of [
		x=>{x.installs.pop();}
		, x=>{const a=x.installs[1];a.clients.java=x.installs[0].clients.java;}
		, x=>{x.installs[2].clients.kotlin.resolution.direct.push("org.jetbrains.kotlin:kotlin-stdlib");}
		, x=>{delete x.installs[3].clients.java.relocated;}
		, x=>{x.installs[0].clients.kotlin.source=x.installs[0].clients.java.source;}]){
		const copy=structuredClone(c);change(copy);assert.throws(()=>checkOwnedMavenInstalls(previous,copy,false));
		}
});
