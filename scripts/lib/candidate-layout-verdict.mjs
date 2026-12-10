/** @file Distinguish observed package-metadata controls from original or release-qualifying evidence. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {systemsHostNull} from "./candidate-systems-null-packages.mjs";

export const installBaseline="4f707f12a0c69cb0c39407c231995ce21b1ea3718b44b989b252e4df4028730f";
export const layouts=["original","inline","stale-first","response-file"];
const origin="$ORIGIN/../lib",rsp="lib/lean-bridge-bin-layout.rsp";
/**
 * Verify four metadata controls for one original HostNull archive; keep only stable observations.
 *
 * @param profile - C, C++ or WIT/WASI public caller.
 * @param ref - Original authenticated install-control row.
 * @param trials - Actual results from four independent temporary SDKs.
 */
export function summarizeLayouts(profile,ref,trials)
{
	const modes=profile==="wit-wasi"?["direct","pkg-config"]:["direct","config","pkg-config"];
	const pc="lib/pkgconfig/host-null-demo"+(profile==="wit-wasi"?"-wit":"")+".pc";
	const config="lib/cmake/LeanBridgeHostNullDemo/LeanBridgeHostNullDemoConfig.cmake";
	const selection=sha256(canonicalJson(ref.built.selected)),cases={};
	assert.deepEqual(Object.keys(trials).sort(),[...layouts].sort());
	for(const recipe of layouts)
	{
		const row=trials[recipe],rows={};
		assert.deepEqual([row.archive,row.caller],[ref.archive,ref.caller]);
		assert.deepEqual(Object.keys(row.rows).sort(),[...modes].sort());
		const response=recipe==="response-file"||recipe==="stale-first";
		const files=recipe==="original"?[]:[pc,...profile==="wit-wasi"?[]:[config],...response?[rsp]:[]];
		assert.deepEqual(Object.keys(row.edits).sort(),files.sort());
		for(const f of Object.values(row.edits))
		{assert.match(f.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(f.bytes)&&f.bytes>0);}
		if(response)assert.deepEqual(row.edits[rsp],{bytes: Buffer.byteLength("-Wl,-rpath,"+origin+"\n"),sha256: sha256("-Wl,-rpath,"+origin+"\n")});
		for(const mode of modes)
		{
			const r=row.rows[mode],{search}=r.installed;assert.equal(r.sameBinary,true);assert.deepEqual(search,r.relocated.search);
			const good=response||(recipe==="inline"&&mode==="direct");
			const first=good||(recipe==="original"&&mode!=="config");
			assert.deepEqual([r.installed.exit,r.relocated.exit],[first?0:127,good?0:127]);
			if(recipe==="stale-first")assert.deepEqual(search,[{tag: "RUNPATH",paths: [mode==="config"?"<trial>/initial sdk/lib":"<trial>/initial sdk/lib/pkgconfig/../../lib",origin]}]);
			else if(good)assert.deepEqual(search,[{tag: "RUNPATH",paths: [origin]}]);
			else if(recipe==="inline")assert.deepEqual(search,[{tag: "RUNPATH",paths: ["$"+origin]}]);
			else if(mode==="config")assert.deepEqual(search,[]);
			else assert.deepEqual(search,[{tag: "RUNPATH",paths: ["<trial>/initial sdk/lib/pkgconfig/../../lib"]}]);
			const observations={};
			for(const k of ["installed","relocated"])
			{
				const s=r[k];
				if(s.exit===0)
				{
					assert.deepEqual(s.selected,ref.built.selected);assert.equal(s.checks,systemsHostNull[profile].checks);
					assert.equal(s.missing,undefined);observations[k]={exit: 0,checks: s.checks,selection};
				}
				else
				{
					assert.equal(s.missing,ref.relocated.missing);assert.equal(s.selected,undefined);assert.equal(s.checks,undefined);
					observations[k]={exit: 127,missing: s.missing};
				}
			}
			assert.equal(r.reoccupied,response?(recipe==="stale-first"?"previous-prefix":"moved-sdk"):undefined);
			rows[mode]={sameInstalledBinary: true,search,...observations,...response?{reoccupied: r.reoccupied}:{}};
		}
		cases[recipe]={edits: row.edits,rows};
	}
	return {archive: ref.archive,caller: ref.caller,selection,cases};
}
