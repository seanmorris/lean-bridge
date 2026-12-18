/** @file A summary line from a Ruby consumer must come from the selected, installed native gem. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {rubyPublicCorpusResult} from "../scripts/lib/repaired-ruby-corpus.mjs";
import {compareRubyInstalls} from "../scripts/lib/repaired-ruby-observations.mjs";
import {repairedRubyLane,scriptedCorpusClaims,scriptedCorpusLane} from "../scripts/lib/successor-scripted-corpus.mjs";

const p=JSON.parse(readFileSync(new URL("../docs/evidence/successor-c601940/rubygems-corpus-hosted.json",import.meta.url)));
const ruby=p.tools.version,dir="/isolated/gems/component";
test("the structured Ruby client must select the installed API, runtime and actual rejected cases",()=>{
	const row=p.results["structured-callables"][0],payload={...row.facts.public,ruby,api: dir+"/lib/lean_bridge/structured.rb"};
	const run=out=>rubyPublicCorpusResult("structured-callables",JSON.stringify(out),row,dir,{});
	assert.deepEqual(run(payload),row.facts.public);
	for(const mutate of [r=>{r.rejected--;},r=>{r.shapes.pop();},r=>{r.api="/source/lib/lean_bridge/structured.rb";},r=>{r.ruby="another Ruby";}])
	{const bad=structuredClone(payload);mutate(bad);assert.throws(()=>run(bad));}
});
test("stock gem selection, source identity and both runs must agree with the original caller",()=>{
	const row=p.results.callables[0],full="callables-api-1.0.0-x86_64-linux",r=row.facts.relocation;
	const {archive,caller,runs,...closure}=r;void runs;
	const resolution={manager: "gem",toolVersion: "3.5.22",requested: ["callables-api=1.0.0"],selected: "callables-api",version: "1.0.0",file: full+".gem",archive,stdout: "Successfully installed "+full+"\n1 gem installed\n",specs: [full+".gemspec"]};
	const hosted={archive,inner: row.inner,sources: {"ruby.rb": caller},resolution,closure,observations: [false,true].map(relocated=>({relocated,public: {checks: row.facts.checks}}))};
	const local=structuredClone(hosted);local.closure.interpreterSha256="e".repeat(64);const compare=(a,b)=>compareRubyInstalls("callables",row,a,b,closure.interpreterSha256);
	compare(hosted,local);
	for(const change of [v=>{v.resolution.requested=[];},v=>{v.resolution.specs.push("extra");},v=>{v.sources["ruby.rb"]=row.inner;},v=>{v.observations.pop();},v=>{v.observations[1].public.checks--;},v=>{v.closure.receiptSha256=archive;}])
	{const wrong=structuredClone(hosted);change(wrong);assert.throws(()=>compare(wrong,wrong));}
	local.closure.packageFileSetSha256="0".repeat(64);assert.throws(()=>compare(hosted,local));
});
test("a green earlier Ruby corpus cannot authenticate repaired installations",()=>{
	const h=p.hosted;assert.deepEqual(scriptedCorpusClaims("ruby",scriptedCorpusLane("ruby",h.run,h.job),p),p.positions);
	assert.throws(()=>scriptedCorpusClaims("ruby",repairedRubyLane(h.run,h.job),p));
	assert.throws(()=>scriptedCorpusClaims("ruby",repairedRubyLane(48970260033,150619229213),p));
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
