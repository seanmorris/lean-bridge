/** @file A nominally different callback reply or a returned Lean function must not qualify a host-object reply. */
import assert from "node:assert/strict";
import test from "node:test";
import {workerReviewBytes,checkWorkerHandoff} from "../scripts/lib/successor-native-worker-sdk.mjs";

test("the original worker's Box argument and Dial reply are independently identified on both author interfaces",()=>{
	for(const h of ["c","cpp"])
	{
		const api=JSON.parse(workerReviewBytes(h));checkWorkerHandoff(h,api);assert.throws(()=>checkWorkerHandoff(h==="c"?"cpp":"c",api));
		const fn=api.declarations.find(f=>f.id==="lean:Jobs.handoff");
		const lookup=api.types.find(t=>t.id===fn.parameters[1].type.id);
		const measure=api.types.find(t=>t.id===fn.parameters[2].type.id);
		lookup.callable.result.type.id="host:meter.Box";assert.throws(()=>checkWorkerHandoff(h,api));lookup.callable.result.type.id="host:meter.Dial";
		measure.callable.parameters[0].ownership="copy";assert.throws(()=>checkWorkerHandoff(h,api));measure.callable.parameters[0].ownership="lease";
		lookup.source.extensions["lean-bridge.dev/callback-scheduler"]="foreign";assert.throws(()=>checkWorkerHandoff(h,api));
	}
});
