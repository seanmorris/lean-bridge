/** @file Diagnose the pinned inventory independently of installed-host receipts. Never modify the candidate. */
import assert from "node:assert/strict";
import { execFileSync,spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { bindingIrTypeFacets,validateTypeSurface } from "../src/adoption/type-surface.mjs";
import { typeSurfaceEvidenceFiles } from "../src/adoption/type-surface-evidence-receipt.mjs";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const successor=process.argv[2]==="--successor",candidate=successor?"c601940973e36c37c08b118f29538180f435b2ae":corpusCandidate;
const [mode,output,...rest]=process.argv.slice(successor?3:2); assert.ok(["--size","--suspects","--live","--verify"].includes(mode) && !rest.length);
const cwd=fileURLToPath(new URL("../",import.meta.url)), git=(args,opts={})=>execFileSync("git",args,{cwd,maxBuffer: 140<<20,...opts});
const file=f=>git(["show",candidate+":"+f]), inventory="docs/type-surface.v1.json", proposal="74f72a31dcb922af83906e0b450b08906f99729a";
for(const f of ["src/adoption/type-surface.mjs","src/adoption/type-surface-evidence-receipt.mjs","schema/type-surface.schema.json","package-lock.json"])
	assert.deepEqual(file(f),readFileSync(new URL("../"+f,import.meta.url)));
const irSchema=JSON.parse(file("schema/binding-ir.schema.json")), consumers=JSON.parse(file("docs/consumer-support.v1.json"));
const bytes=file(inventory), document=JSON.parse(bytes), facets=bindingIrTypeFacets(irSchema);
const mismatch=Object.keys(facets).filter(k=>[...document.irFacets[k]].sort().join()!==[...facets[k]].sort().join());
const missing=facets.hostTarget.filter(k=>!document.irFacets.hostTarget.includes(k));
const proposedBlob=git(["rev-parse",proposal+":"+inventory]).toString().trim();
if(successor)
{
	assert.deepEqual(mismatch,[]);assert.deepEqual(missing,[]);
	assert.equal(git(["rev-parse",candidate+":"+inventory]).toString().trim(),proposedBlob);
}
else
{
	assert.deepEqual(mismatch,["hostTarget"]);assert.throws(()=>validateTypeSurface(document,{irSchema,consumers}),/IR hostTarget: unclassified or missing entries/u);
	const before='    "hostTarget": '+JSON.stringify(document.irFacets.hostTarget,null,2).replaceAll("\n","\n    ");
	const after='    "hostTarget": '+JSON.stringify(facets.hostTarget,null,2).replaceAll("\n","\n    ");
	const i=bytes.indexOf(before);assert.ok(i>=0);assert.equal(bytes.indexOf(before,i+1),-1);
	assert.equal(createHash("sha1").update("blob "+(bytes.length+Buffer.byteLength(after)-Buffer.byteLength(before))+"\0")
		.update(bytes.subarray(0,i)).update(after).update(bytes.subarray(i+Buffer.byteLength(before))).digest("hex"),proposedBlob);
	document.irFacets.hostTarget=facets.hostTarget;
}
validateTypeSurface(document,{irSchema,consumers});
const paths=typeSurfaceEvidenceFiles(document), required=new Map(paths.map(f=>[f.path,f.sha256])), blobs=new Map(), locations=new Map();
const tree=spawn("git",["ls-tree","-rz",candidate],{cwd,stdio: ["ignore","pipe","inherit"]}), finished=once(tree,"close");
tree.stdout.setEncoding("utf8"); let tail="";
for await(const chunk of tree.stdout)
{
	const lines=(tail+chunk).split("\0"); tail=lines.pop();
	for(const entry of lines)
	{
		const tab=entry.indexOf("\t"), path=entry.slice(tab+1), expected=required.get(path); if(!expected) continue;
		const [perms,type,oid]=entry.slice(0,tab).split(" ");
		assert.ok(["100644","100755"].includes(perms) && type==="blob",path); required.delete(path);
		if(blobs.has(oid)) assert.equal(blobs.get(oid),expected,path); else blobs.set(oid,expected);
		if(!locations.has(oid)) locations.set(oid,[]); locations.get(oid).push(path);
	}
}
assert.deepEqual(await finished,[0,null]); assert.equal(tail,""); assert.equal(required.size,0,[...required.keys()].slice(0,4).join());
const variants=new Map();
for(const [oid,expected] of blobs)
{
	if(!variants.has(expected)) variants.set(expected,[]); variants.get(expected).push(oid);
}
const suspects=[...variants.values()].filter(group=>group.length>1).flat().sort();
const live=[...locations].filter(([,refs])=>refs.some(p=>!p.startsWith("docs/evidence/"))).map(([oid])=>oid);
const oids=mode==="--live" ? [...new Set([...live,...suspects])].sort() : mode==="--suspects" ? suspects : [...blobs.keys()].sort();
const input=oids.join("\n")+"\n";
const entries=git(["cat-file","--batch-check=%(objectname) %(objecttype) %(objectsize)"],{input,encoding: "utf8"}).trimEnd().split("\n");
assert.equal(entries.length,oids.length);
const sizes=entries.map((entry,index)=>{const [oid,type,count]=entry.split(" "); assert.equal(oid,oids[index]); assert.equal(type,"blob");
	const size=Number(count); assert.ok(Number.isSafeInteger(size) && size>=0); return size;});
const mismatches=[], authenticated=new Map();
if(mode!=="--size")
{
	// One Git decompressor, one running hash and no materialized checkout of historical evidence.
	const reader=spawn("git",["cat-file","--batch"],{cwd,stdio: ["pipe","pipe","inherit"]}), end=once(reader,"close");
	reader.stdin.end(input); let header="",index=0,left=0,hash=null;
	for await(const chunk of reader.stdout)
	{
		let pos=0;
		while(pos<chunk.length)
		{
			if(!hash)
			{
				const lf=chunk.indexOf(10,pos);
				if(lf<0)
				{ header+=chunk.toString("ascii",pos); break; }
				header+=chunk.toString("ascii",pos,lf); assert.equal(header,entries[index]); header="";
				left=sizes[index]; hash=createHash("sha256"); pos=lf+1;
			}
			if(left>0)
			{
				const n=Math.min(left,chunk.length-pos); hash.update(chunk.subarray(pos,pos+n)); left-=n; pos+=n;
			}
			if(left===0 && pos<chunk.length)
			{
				assert.equal(chunk[pos++],10);
				const oid=oids[index],actual=hash.digest("hex"),expected=blobs.get(oid);
				if(actual!==expected) mismatches.push({oid,actual,expected,paths: locations.get(oid)});
				else authenticated.set(expected,oid);
				hash=null; index++;
			}
		}
	}
	assert.deepEqual(await end,[0,null]); assert.equal(index,oids.length); assert.equal(header,""); assert.equal(hash,null);
}
const byPath=new Map(mismatches.flatMap(entry=>entry.paths.map(p=>[p,entry]))), sources=new Map();
for(const evidence of document.evidence) for(const f of evidence.files)
{
	if(!byPath.has(f.path)) continue; assert.doesNotMatch(f.path,/[\r\n]/u);
	const key=evidence.revision+":"+f.path;
	if(!sources.has(key)) sources.set(key,{entry: byPath.get(f.path),records: []}); sources.get(key).records.push(evidence.id);
}
for(const entry of mismatches)
{
	const counterpart=authenticated.get(entry.expected);
	entry.identicalRetainedPaths=counterpart ? locations.get(counterpart).filter(p=>p.startsWith("docs/evidence/")) : [];
	entry.citations=[];
}
// A citation can only move to its producer when the bytes there really match.
// Resolve in one Git batch. Do not substitute a same-named historical file.
if(sources.size && !successor)
{
	const commits=[...new Set([...sources.keys()].map(ref=>ref.split(":")[0]))].sort();
	const exists=git(["cat-file","--batch-check=%(objectname) %(objecttype)"],{input: commits.join("\n")+"\n",encoding: "utf8"}).trimEnd().split("\n");
	assert.deepEqual(exists,commits.map(c=>c+" commit"),"Fetch the cited revisions before diagnosing their paths");
	const refs=[...sources.keys()], lines=git(["cat-file","--batch-check=%(objectname) %(objecttype)"],{input: refs.join("\n")+"\n",encoding: "utf8"}).trimEnd().split("\n");
	assert.equal(lines.length,refs.length); const hashCache=new Map();
	for(const [i,ref] of refs.entries())
	{
		const {entry,records}=sources.get(ref);
		if(lines[i]===ref+" missing") entry.citations.push({ref,records,producer: "missing"});
		else
		{
			const [oid,type]=lines[i].split(" "); assert.equal(type,"blob"); assert.match(oid,/^[a-f0-9]{40}$/u);
			if(!hashCache.has(oid)) hashCache.set(oid,sha256(git(["cat-file","blob",oid])));
			const actual=hashCache.get(oid);
			entry.citations.push({ref,records,oid,actual,producer: actual===entry.expected ? "match" : "mismatch"});
		}
	}
}
const result=canonicalJson({
	scope: "inventory-diagnosis-no-installed-cells",candidate
	, proposal,proposedBlob,missing,observations: document.observations.length
	, paths: paths.length,citationsSha256: sha256(canonicalJson(paths))
	, uniqueGitBlobs: blobs.size,ambiguousBlobs: suspects.length
	, selectedBytes: sizes.reduce((n,s)=>n+s,0),selectedBlobs: oids.length,mode
	, allEvidenceBytesVerified: mode==="--verify" && !mismatches.length
	, ...(successor?{historicalCitationsReplayed: false,affectedRecords: [...new Set([...sources.values()].flatMap(v=>v.records))].sort()}:{}),mismatches
});
if(output) await writeFile(output,result,{flag: "wx"}); else process.stdout.write(result);
if(mismatches.length) process.exitCode=1;
