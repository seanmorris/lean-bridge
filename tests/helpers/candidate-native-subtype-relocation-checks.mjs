import assert from "node:assert/strict";
import test from "node:test";
import {checkNativeSubtypeExecutions} from "../../scripts/lib/candidate-native-callback-subtype.mjs";
test("C and C++ need a moved executable resolving its own adapter and runtime",()=>{
	for(const [h,n,lib] of [["c",16,"libcallbacksubtypes_gmp.so"],["cpp",13,"libcallbacksubtypes.so"]]){
		const value={profile:h,runpath:"$ORIGIN/lib",compilerFreeExecution:true,runs:[false,true].map(relocated=>({relocated,stdout:"callback-subtype-native-ok:"+n+"\n",libraries:[lib,"libleanshared.so"]}))};
		checkNativeSubtypeExecutions(value,h,n,lib);
		for(const edit of [v=>v.runs.pop(),v=>v.runs[1].relocated=false,v=>v.runs[0].libraries.pop(),v=>v.runs[1].libraries.shift(),v=>v.runs[1].stdout="ok\n",v=>v.profile="java",v=>v.runpath="/tmp/original/lib"]){
			const v=structuredClone(value);edit(v);assert.throws(()=>checkNativeSubtypeExecutions(v,h,n,lib));
		}
	}
});
