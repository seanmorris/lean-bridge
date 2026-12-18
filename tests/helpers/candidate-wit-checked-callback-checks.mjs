/** @file Require the relocated Wasmtime client to load its own checked callback dependencies. */
import assert from "node:assert/strict";
import test from "node:test";
import {witRuntimeLibraries} from "../../scripts/lib/candidate-wit-checked-callbacks.mjs";

test("a relocated Wasmtime caller must load the complete shipped closure from its own deployment",()=>{
	const root="/tmp/relocated",pkg="callback-subtypes-1.0.0-wit-wasi",libs=["lib/libcallbacksubtypes_wasmtime.so","lib/libleanshared.so","lib/libwasmtime.so"];
	const output={checks: 26,loadedLibraries: ["linux-vdso.so.1",...libs.map(p=>root+"/"+pkg+"/"+p),"/lib/x86_64-linux-gnu/libc.so.6"]};
	assert.deepEqual(witRuntimeLibraries(output,root,pkg,26,libs),libs);
	for(const edit of [v=>v.loadedLibraries.pop()&&v.loadedLibraries.pop(),v=>v.loadedLibraries.push("/tmp/author/libhost.so"),v=>v.loadedLibraries[2]=v.loadedLibraries[1],v=>v.checks=18,v=>v.loadedLibraries[1]="/usr/lib/libcallbacksubtypes_wasmtime.so"])
{
		const v=structuredClone(output);edit(v);assert.throws(()=>witRuntimeLibraries(v,root,pkg,26,libs));
}
	assert.throws(()=>witRuntimeLibraries(output,root+"-old",pkg,26,libs));
});
