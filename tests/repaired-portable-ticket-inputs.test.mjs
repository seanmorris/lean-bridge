/** @file A repair must use the original two author trees, application programs and observation helpers. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkPortableTicketAuthor,checkPortableTicketPrograms} from "../scripts/lib/repaired-portable-ticket-inputs.mjs";
const read=f=>readFileSync(new URL("../"+f,import.meta.url));
test("both portable Ticket authors and all fourteen product inputs match their earlier hosted identities",()=>{
	const raw=read("docs/evidence/successor-c601940/portable-exchange-base-hosted.json"),p=JSON.parse(raw);
	assert.equal(Object.keys(p.inputs).length,14);
	for(const [route,other] of [["ordinary","reviewed"],["reviewed","ordinary"]])
	{
		checkPortableTicketAuthor(route,p.packed[route].tree,p.inputs);
		assert.throws(()=>checkPortableTicketAuthor(route,p.packed[other].tree,p.inputs));
		for(const key of Object.keys(p.inputs))
		{
			const reduced={...p.inputs};delete reduced[key];assert.throws(()=>checkPortableTicketAuthor(route,p.packed[route].tree,reduced));
		}
	}
});
test("the repaired field callers and Rust ownership exchange are the same public programs",()=>{
	const f=JSON.parse(read("docs/evidence/successor-c601940/portable-fields-hosted.json")),src=h=>read("scripts/fixtures/candidate-portable-fields/fields."+h);
	const sources=Object.fromEntries([["python","py"],["ruby","rb"],["rust","rs"]].map(([h,e])=>[h,sha256(src(e))]));
	assert.deepEqual(sources,f.sources);const rs=read("scripts/fixtures/candidate-ticket-exchange.rs");
	checkPortableTicketPrograms(sources,rs);assert.throws(()=>checkPortableTicketPrograms(sources,src("rs")));
	assert.throws(()=>checkPortableTicketPrograms({...sources,ruby: sources.python},rs));
});
