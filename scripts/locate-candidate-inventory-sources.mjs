/** @file Locate exact bytes for stale live paths without treating another revision as an observed execution. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [output,...rest]=process.argv.slice(2); assert.ok(!rest.length);
const cwd=fileURLToPath(new URL("../",import.meta.url)), git=(args,options={})=>execFileSync("git",args,{cwd,maxBuffer: 32<<20,...options});
const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/inventory-live-drift.json",import.meta.url)), audit=JSON.parse(raw);
const auditHash=sha256(raw); assert.equal(auditHash,"032fef3f208a863a0d6594cdec6334dc2f4b7b57f6f03484d62746d89c0a0873");
assert.equal(audit.candidate,corpusCandidate);
const wanted=new Map();
for(const row of audit.mismatches) for(const path of row.paths)
{
	assert.ok(!wanted.has(path) && !path.startsWith("docs/evidence/")); wanted.set(path,row);
}
const text=(args,options)=>git(args,{...options,encoding: "utf8"}).trimEnd().split("\n");
const paths=[...wanted.keys()].sort(), changes=new Map(paths.map(p=>[p,[]])), oids=new Map();
const history=text(["log","--first-parent","--diff-merges=first-parent","--root","--reverse","--no-renames","--no-abbrev","--raw","--format=change %H",corpusCandidate,"--",...paths]);
let commit;
for(const line of history)
{
	if(!line) continue;
	if(line.startsWith("change "))
	{
		commit=line.slice(7); assert.match(commit,/^[a-f0-9]{40}$/u); continue;
	}
	const [fields,path]=line.split("\t"); assert.ok(changes.has(path)); const [,mode,,oid]=fields.split(" ");
	if(mode==="000000") continue; assert.match(mode,/^100(?:644|755)$/u); assert.match(oid,/^[a-f0-9]{40}$/u);
	changes.get(path).push({commit,oid}); oids.set(oid,null);
}
const objects=[...oids.keys()].sort();
const details=text(["cat-file","--batch-check=%(objectname) %(objecttype) %(objectsize)"],{input: objects.join("\n")+"\n"});
assert.equal(details.length,objects.length); let bytesRead=0;
for(let i=0;i<details.length;)
{
	const start=i; let bytes=0;
	do
	{
		const [oid,type,s]=details[i].split(" "); assert.equal(oid,objects[i]); assert.equal(type,"blob");
		const size=Number(s); assert.ok(Number.isSafeInteger(size) && size>=0 && size<2**22); bytes+=size; i++;
	} while(i<details.length && bytes<(12<<20));
	const batch=git(["cat-file","--batch"],{input: objects.slice(start,i).join("\n")+"\n"}); let offset=0;
	for(let k=start;k<i;k++)
	{
		const lf=batch.indexOf(10,offset); assert.equal(batch.toString("ascii",offset,lf),details[k]);
		const size=Number(details[k].split(" ")[2]), end=lf+1+size; assert.equal(batch[end],10);
		oids.set(objects[k],sha256(batch.subarray(lf+1,end))); offset=end+1;
	}
	assert.equal(batch.length,offset); bytesRead+=bytes;
}
const revisions=[...new Set(audit.mismatches.flatMap(m=>m.citations.map(c=>c.ref.split(":")[0])))];
const parents=new Map(text(["rev-list","--parents",corpusCandidate,...revisions]).map(line=>{const [ref,...p]=line.split(" "); return [ref,p];}));
const cached=new Map();
const ancestors=ref=>{
	if(!cached.has(ref))
	{
		const result=new Set(), stack=[ref];
		while(stack.length)
		{
			const x=stack.pop(); if(result.has(x)) continue;
			result.add(x); stack.push(...parents.get(x));
		}
		cached.set(ref,result);
	}
	return cached.get(ref);
};
const rows=[];
for(const path of paths)
{
	const m=wanted.get(path), witnesses=changes.get(path).filter(c=>oids.get(c.oid)===m.expected);
	const declared=m.citations.filter(c=>c.ref.slice(41)===path);
	const references=declared.map(c=>{
		const ref=c.ref.slice(0,40);
		const temporal=c.producer==="match" ? "exact-at-declared-revision"
			: !witnesses.length ? "no-first-parent-witness"
				: witnesses.some(w=>ancestors(ref).has(w.commit)) ? "earlier-witness-but-not-at-declared-revision"
					: witnesses.every(w=>ancestors(w.commit).has(ref)) ? "only-later-first-parent-witnesses" : "divergent-or-mixed-history";
		return {revision: ref,atRevision: c.producer,temporal,records: c.records};
	});
	rows.push({path,expected: m.expected,candidate: m.actual,witnesses,references});
}
// Independently resolve every proposed commit:path; do not trust a raw diff line in isolation.
const pins=rows.flatMap(r=>r.witnesses.map(w=>({ref: w.commit+":"+r.path,oid: w.oid})));
if(pins.length) assert.deepEqual(text(["cat-file","--batch-check=%(objectname)"],{input: pins.map(p=>p.ref).join("\n")+"\n"}),pins.map(p=>p.oid));
// The input already retains every declared reference and record name. Preserve
// the path-level witnesses and outcome counts, not another copy of the input.
const counts=refs=>Object.fromEntries([...new Set(refs.map(r=>r.temporal))].sort().map(k=>[k,refs.filter(r=>r.temporal===k).length]));
const outcomes=counts(rows.flatMap(r=>r.references));
const summary=rows.map(({references,...row})=>({...row,outcomes: counts(references)}));
const result=canonicalJson({
	scope: "historical-source-locations-no-installed-cells"
	, candidate: corpusCandidate, audit: auditHash
	, objectsHashed: objects.length, bytesRead, outcomes, rows: summary
});
if(output) await writeFile(output,result,{flag: "wx"}); else process.stdout.write(result);
