/** @file Compile and run the unchanged public caller against a prebuilt SDK, before and after moving it. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {callbackBytes,callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {collectionOutput} from "./lib/native-value-loader-output.mjs";
const [row,archive,caller]=await Promise.all(["row.json","sdk.tar.gz","caller"].map(file=>readFile(file)));
const r=JSON.parse(row);let stock;
if(r.oracle)
{
	const header=await readFile("c-family.h");assert.equal(callbackBytes(header),r.oracle.header);
	stock={
		prepareClient: app=>writeFile(join(app,"c-family.h"),header,{flag: "wx"})
		, normalize: stdout=>{
			const o=JSON.parse(stdout);assert.deepEqual([o.results.length,o.errors.length],[r.checks,r.oracle.errors]);return stdout;
		}
	};
}
if(r.valueSuite)
{
	assert.ok(!r.oracle && ["collections","compounds"].includes(r.valueSuite));
	stock=r.valueSuite==="collections"?{normalize: (out,sdk)=>collectionOutput(out,sdk,r.libraries,r.summary)}:{};
}
process.stdout.write(JSON.stringify(await callbackSdkMove(r,archive,caller,stock)));
