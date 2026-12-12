/** @file Observe the public scalar result or a nested weight field separately from callback arguments and replies. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {positiveExportResult,positiveSource} from "./candidate-portable-subtype-result.mjs";
import {weightedFieldSite,weightSite,weightSource} from "./repaired-weighted-field.mjs";
import {runStrictWeightCaller} from "./candidate-ts-records.mjs";
import {installSuccessorNpmByName} from "./successor-npm-name-install.mjs";
import {namedCallbackPositions} from "./successor-npm-checked-positions.mjs";

const typedWeight="cc590d6846b56aa3b59a370c33755c90e3c04b9a8bd565b0886a14734ecd8c9a";
const scalarSite={declaration: "lean:CallbackSubtypes.callHost",position: "result",carrier: {kind: "primitive",name: "nat"},refinement: {kind: "subtype",constructor: null}};
/**
 * Read the semantic site from each shipped archive, not the development checkout. The original TS interval
 * caller never reads a weight; compile and run a distinct typed client before crediting that field.
 *
 * @param folder - The selected, authenticated upload root.
 * @param named - Named installations and public observations for both author routes.
 */
export async function readNpmRefinementSites(folder,named)
{
	const scalar=named.suite==="callback-subtype",routes={};assert.ok(scalar||named.suite==="callback-checked-record");
	for(const {route,facts} of named.routes)
	{
		let site;
		for(const pass of ["first","second"])
		{
			const dir=join(folder,pass,"records",route,"handoff"),data=await readFile(join(dir,"component-package-receipt.json"));
			assert.equal(sha256(data),facts.receipt);const receipt=JSON.parse(data);assert.match(receipt.package.archive,/^[\w.-]+\.tgz$/u);
			const raw=await readFile(join(dir,receipt.package.archive));assert.equal(sha256(raw),facts.component);
			const bytes=readClosedPackageTarGz(raw,{root: "package",maxInput: 16<<20,maxBytes: 64<<20}).get("metadata/binding-ir.json");
			assert.equal(sha256(bytes),facts.ir);const ir=JSON.parse(bytes);assert.equal(hashBindingIr(ir),facts.binding);
			const observed=scalar?positiveExportResult(ir):weightedFieldSite(ir);if(site)assert.deepEqual(observed,site);site=observed;
		}
		const typed=scalar?null:await runStrictWeightCaller(join(folder,"first","records",route,"handoff"),installSuccessorNpmByName);
		routes[route]={site,ir: facts.ir,component: facts.component,...typed?{typed}:{}};
	}
	return routes;
}
/**
 * Require semantic sites, the executed unchanged JS assertions in each browser and an actual typed result.
 *
 * @param record - Named install receipt augmented with independently inspected packaged IR.
 * @param [repair] - Require the repaired producer; false only for exercising the historical control.
 */
export function npmRefinementPositions(record,repair=true)
{
	namedCallbackPositions(record,repair);const scalar=record.suite==="callback-subtype",ids=[],{sources}=record.named;
	assert.equal(sources.lean,scalar?positiveSource:weightSource);
	assert.equal(sources.original,scalar?"648780ecba3a45cb2138afa3cb6cb58bc577dae4b84c73607bf127e2ba482f34":"a12c3baab79f6f58256f5e9d24d21d3acce1f5c476de7fb84ad4f1a532e3a4e3");
	assert.deepEqual(Object.keys(record.refinements).sort(),["ordinary","reviewed"]);
	for(const {route,facts,clients} of record.named.routes)
	{
		const w=record.refinements[route],original=clients.profiles["node-typescript"];
		assert.deepEqual([w.site,w.ir,w.component],[scalar?scalarSite:weightSite,facts.ir,facts.component]);
		if(scalar)
		{assert.equal(w.typed,undefined);assert.equal(original.result.reply,"2");assert.ok(original.result.badReply&&original.result.badArgument);}
		else
		{
			const t=w.typed;assert.deepEqual(t.result,{valid: "3",zeroWeight: true,aboveLimit: true,recovered: "0",disposed: true});
			assert.deepEqual([t.sourceSha256,t.resolved,t.relocated,t.component,t.runtime,t.declarationsSha256,t.receiptSha256,t.compilerSha256],[typedWeight,original.resolved,true,facts.component,facts.runtime,facts.declarations,facts.receipt,original.compilerSha256]);
			assert.match(t.emittedSha256,/^[a-f0-9]{64}$/u);
		}
		for(const host of npmContractProfiles)ids.push([host,"subtype",route==="ordinary"?"ordinary-source":"reviewed-ir",scalar?"result":"field"].join("/"));
	}
	return ids.sort();
}
