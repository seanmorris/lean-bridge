/** @file A summary line from a Ruby consumer must come from the selected, installed native gem. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {rubyPublicCorpusResult} from "../scripts/lib/repaired-ruby-corpus.mjs";

const p=JSON.parse(readFileSync(new URL("../docs/evidence/successor-c601940/rubygems-corpus-hosted.json",import.meta.url)));
const ruby=p.tools.version,dir="/isolated/gems/component";
test("the structured Ruby client must select the installed API, runtime and actual rejected cases",()=>{
	const row=p.results["structured-callables"][0],payload={...row.facts.public,ruby,api: dir+"/lib/lean_bridge/structured.rb"};
	const run=out=>rubyPublicCorpusResult("structured-callables",JSON.stringify(out),row,dir,{});
	assert.deepEqual(run(payload),row.facts.public);
	for(const mutate of [r=>{r.rejected--;},r=>{r.shapes.pop();},r=>{r.api="/source/lib/lean_bridge/structured.rb";},r=>{r.ruby="another Ruby";}])
	{const bad=structuredClone(payload);mutate(bad);assert.throws(()=>run(bad));}
});
test("the compound Ruby client must load each native library from the selected gem",()=>{
	const row=p.results.compounds[0],files=Object.fromEntries(["core","bridge","shared"].map(n=>["lib/"+n+".so",{sha256: "a".repeat(64)}]));
	const native=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,v.sha256])),checks=row.facts.checks;
	const data={checks,ruby,api: dir+"/lib/lean_bridge/compounds.rb",gem_root: dir,native_libraries: native};
	const run=p=>rubyPublicCorpusResult("compounds",JSON.stringify(p),row,dir,files);
	assert.deepEqual(run(data),{checks,libraries: native});assert.throws(()=>run({...data,gem_root: "/source"}));
	assert.throws(()=>run({...data,native_libraries: {}}));assert.throws(()=>run({...data,checks: 0}));
	const primitive=p.results.callables[0];assert.deepEqual(rubyPublicCorpusResult("callables","callable-ruby-ok:"+primitive.facts.checks+"\n",primitive,dir,{}),{checks: primitive.facts.checks});
	assert.throws(()=>rubyPublicCorpusResult("callables","ok\n",primitive,dir,{}));
});
