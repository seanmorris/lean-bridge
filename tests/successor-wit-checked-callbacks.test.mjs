/** @file Only the Subtype case contains both a checked host result and a checked closure input. */
import assert from "node:assert/strict";
import test from "node:test";
import {witCheckedCallbackSuite} from "../scripts/lib/successor-wit-checked-callbacks.mjs";

for(const kind of ["subtype","fin"])
{
	test("the installed Wasmtime "+kind+" caller earns only its exercised directions",async()=>{
		const suite=witCheckedCallbackSuite(kind),sub=kind==="subtype",source=(await suite.programs()).original.toString();
		for(const route of Object.keys(suite.trees))assert.deepEqual(suite.sites(route),(sub?["callback-parameter","callback-result"]:["callback-parameter"]).map(site=>"wit-wasi/"+kind+"/"+route+"/"+site));
		if(sub)
{assert.ok(source.includes("invalid host result rejected"));assert.ok(source.includes("closure rejects zero cleanly"));}
		else
{assert.ok(source.includes("host receives every Fin 5 value"));assert.ok(source.includes("arg0 is not below its Fin 10 bound"));}
	});
}
