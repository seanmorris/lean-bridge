/** @file Host-object field credit is not interchangeable between owners or author routes. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {prepareNativeHostFixture} from "./helpers/native-host-import-check.mjs";
import {gaugeCmake,gaugePublicApi} from "../scripts/lib/successor-gauge-contract.mjs";

test("both native Gauge reviews preserve the Box field, field order and matching host errors",async t=>{
	const tmp=await mkdtemp(join(tmpdir(),"gauge-source-"));t.after(()=>rm(tmp,{recursive: true}));
	for(const host of ["c","cpp"])
	{
		const dir=join(tmp,host);await prepareNativeHostFixture(dir,host);const imports=JSON.parse(await readFile(join(dir,"lean-bridge.hosts.json")));
		const ordinary=gaugePublicApi(host,imports,"ordinary"),review=gaugePublicApi(host,imports,"reviewed");
		const cmake=gaugeCmake(host);assert.equal(cmake.target,"cmake-client");
		assert.ok(cmake.source.includes("find_package(LeanBridgeWorkshop CONFIG REQUIRED)\n"));assert.ok(cmake.source.includes("add_executable(cmake-client consumer."+host+")"));
		assert.throws(()=>gaugePublicApi(host==="c"?"cpp":"c",imports,"reviewed"));
		const fields=api=>api.types.find(t=>t.name==="Pair").fields,member=fields(review)[0];
		assert.deepEqual(fields(review).map(f=>f.name),["lead","sample","sequence","spare"]);
		assert.deepEqual(member.type,{kind: "named",id: "host:meter.Box"});assert.deepEqual(fields(review)[3].type,member.type);
		assert.notEqual(fields(ordinary)[0].documentation.summary,member.documentation.summary);
		member.documentation.summary=fields(ordinary)[0].documentation.summary;assert.deepEqual(review,ordinary);
		assert.equal(review.declarations.find(d=>d.name==="flip").result.ownership,"lease");
	}
});
