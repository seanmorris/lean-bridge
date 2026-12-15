/** @file Keep result-only, uninhabited, and wider-than-machine-word Fin sites distinct. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkDirectFinDeclarations,directFinCallers,directFinChecks,directFinReview} from "../scripts/lib/candidate-direct-fin.mjs";
import {nativeFinReviewedIr} from "./helpers/reviewed-fin-fixture.mjs";
import {nativeFinConsumer} from "./helpers/native-fin-consumers.mjs";

test("independent Fin contract rejects dropped, rounded, and transposed bounds",()=>{
	const original=nativeFinReviewedIr();assert.equal(sha256(canonicalJson(original)),directFinReview);
	checkDirectFinDeclarations(original);
	const cuts=[
		ir=>ir.declarations.pop(),ir=>{ir.declarations[0]=ir.declarations[1];}
		, (_ir,get)=>{get("impossible").parameters[0]=null;}
		, (_ir,get)=>{get("succHuge").result.bound=(2n**64n).toString();}
		, (_ir,get)=>{get("wrap").parameters[0]=get("wrap").result;get("wrap").result=null;}
	];
	for(const cut of cuts)
	{
		const ir=structuredClone(original),get=n=>ir.declarations.find(d=>d.source.declaration==="NativeFin."+n).source.extensions["lean-lang.org/refinements"];
		cut(ir,get);assert.throws(()=>checkDirectFinDeclarations(ir),assert.AssertionError);
	}
});
test("both approved application sources contain the counted recovery loop",()=>{
	for(const p of Object.keys(directFinCallers))
	{
		const source=nativeFinConsumer(p);assert.equal(sha256(source),directFinCallers[p]);
		assert.match(source,/i < 1000/u);assert.match(source,/checks \+= 2000;/u);
		assert.equal(source.split(/\bREQUIRE\(/u).length-2+2000,directFinChecks[p]);
	}
});
