/** @file Require distinct type errors at the two Rust default-argument call sites. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {rustDefaultErrors} from "../../scripts/lib/candidate-portable-defaults.mjs";
const bad=readFileSync(new URL("../fixtures/optional-parameter-consumers/rust-invalid.rs",import.meta.url));
const msg=line=>({reason: "compiler-message",message: {message: "mismatched types",level: "error",code: {code: "E0308"},spans: [{file_name: "src/bin/invalid_defaults.rs",line_start: line,line_end: line,is_primary: true,text: [{text: bad.toString().split("\n")[line-1]}]}]}});
test("Rust defaults require two different type errors at the original public calls",()=>{
	assert.deepEqual(rustDefaultErrors(bad,[msg(2),msg(3)]),[2,3]);
	const edits=[m=>{m.message.code.code="E0425";},m=>{m.message.spans[0].file_name="build.rs";},m=>{m.message.spans[0].text[0].text="other(None)";},m=>{m.message.spans[0].is_primary=false;}];
	for(const edit of edits)
{const m=msg(2);edit(m);assert.throws(()=>rustDefaultErrors(bad,[m,msg(3)]));}
	assert.throws(()=>rustDefaultErrors(bad,[msg(2),msg(2)]));assert.throws(()=>rustDefaultErrors(bad,[msg(3)]));
});
