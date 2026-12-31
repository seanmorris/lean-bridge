/** @file Bind downstream pin changes to a reviewed qualification, including the mixed control. */
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {readFile,rename,rm,writeFile} from "node:fs/promises";
import {imageEngines,readEngineImagePins,validateEngineImagePins} from "../../src/build/engine-images.mjs";
import {qualify} from "./engine-acceptance.mjs";

/**
 * Re-evaluate the entire evidence file against the reviewer-supplied hash and checkout.
 *
 * @param path - Downloaded qualification.
 * @param approved - Independently approved SHA-256.
 * @param revision - Expected master revision.
 * @param definition - Local engine input hash.
 */
export const approvedQualification=async(path,approved,revision,definition)=>{
	const bytes=await readFile(path);
	assert.equal(createHash("sha256").update(bytes).digest("hex"),approved);
	const value=JSON.parse(bytes);
	assert.deepEqual(value,qualify(value.reports,{...value.identity,revision,definition}));
	return value;
};

/**
 * Replace all pins together, only after matching every registry readback to the approved report.
 *
 * @param path - Local pin file.
 * @param qualification - Rechecked evidence.
 * @param records - Publication job records.
 * @param approved - Approved qualification hash.
 */
export const importPins=async(path,qualification,records,approved)=>{
	const pins=await readEngineImagePins(path);
	assert.equal(pins.repository,"ghcr.io/seanmorris/lean-bridge-engine");
	assert.deepEqual(records.map(r=>r.engine).sort(),[...imageEngines].sort());
	const images=records.map(record=>{
		const report=qualification.reports.find(row=>row.engine===record.engine);
		const {engine,engineDefinitionSha256,enginePath,digest}=report;
		assert.deepEqual(record,{schemaVersion: 1,engine,approved,published: true,reference: pins.repository+"@"+digest,readback: digest});
		return {engine,engineDefinitionSha256,enginePath,digest};
	}).sort((a,b)=>a.engine.localeCompare(b.engine));
	const next={...pins,images};
	validateEngineImagePins(next);
	const temporary=path+"."+randomUUID();
	await writeFile(temporary,JSON.stringify(next,null,2)+"\n",{flag: "wx"});
	try
	{
		assert.deepEqual(await readEngineImagePins(temporary),next);
		await rename(temporary,path);
	}
	finally
	{await rm(temporary,{force: true});}
};
