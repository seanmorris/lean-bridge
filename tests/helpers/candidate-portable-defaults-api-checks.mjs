/** @file Distinguish omitted Ruby defaults from explicitly supplied nil values. */
import assert from "node:assert/strict";
import test from "node:test";
import {defaultApiForms,checkDefaultApi} from "../../scripts/lib/candidate-portable-defaults-replay.mjs";
test("Ruby distinguishes omitted option-some from nil and omitted unit from nil",()=>{
	const source=defaultApiForms("ruby","reviewed-ir").join("\n");checkDefaultApi("ruby",source,"reviewed-ir");
	for(const literal of ["Some.new(9)","UNIT"])assert.throws(()=>checkDefaultApi("ruby",source.replace(literal,"nil"),"reviewed-ir"));
});
test("Python preserves reviewed binder names and large Nat defaults in implementation and stubs",()=>{
	const source=defaultApiForms("python","ordinary-source").join("\n");checkDefaultApi("python",source,"ordinary-source");
	assert.throws(()=>checkDefaultApi("python",source,"reviewed-ir"));assert.throws(()=>checkDefaultApi("python",source.replace("184467440737095516160","0"),"ordinary-source"));
});
test("Rust zero-argument macros do not replace the typed full-arity functions",()=>{
	const macro=defaultApiForms("rust","ordinary-source").join("\n");assert.throws(()=>checkDefaultApi("rust",macro,"ordinary-source"));
	const signatures=[["word","u32","u32"],["natural","&BigUint","BigUint"],["text","&str","String"],["character","char","char"],["maybe","&Option<u32>","Option<u32>"],["present","&Option<u32>","Option<u32>"],["unit_value","()","()"]].map(([n,input,out])=>"pub fn "+n+"(arg0: "+input+") -> Result<"+out+", Error> {");
	const source=macro+"\n"+signatures.join("\n");checkDefaultApi("rust",source,"ordinary-source");
	for(const wrong of [source.replace("natural(arg0: &BigUint)","natural(arg0: u32)"),source.replace("$crate::present(&Some(9))","$crate::present(&None)")])assert.throws(()=>checkDefaultApi("rust",wrong,"ordinary-source"));
});
