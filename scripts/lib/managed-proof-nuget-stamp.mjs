/** @file Compare the complete NuGet receipt while accounting for the source revision embedded by MSBuild. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const assembly="lib/net8.0/LeanBridge.Directprooferasure.dll",manifest="lean-bridge/native-dotnet.json";
const sum=o=>sha256(canonicalJson(o)),align=n=>Math.ceil(n/4)*4;
/**
 * Normalize the embedded product revision after validating the assembly structure.
 *
 * @param original - Original assembly bytes.
 * @param rev - Expected product revision embedded in the assembly.
 */
export function assemblyWithoutRevision(original,rev)
{
	assert.match(rev,/^[a-f0-9]{40}$/u);const b=Buffer.from(original);
	assert.equal(b.toString("ascii",0,2),"MZ");const pe=b.readUInt32LE(0x3c);assert.equal(b.readUInt32LE(pe),0x4550);
	const opt=pe+24,sections=opt+b.readUInt16LE(pe+20),count=b.readUInt16LE(pe+6);
	assert.equal(b.readUInt16LE(opt),0x10b);
	const file=rva=>{
		for(let i=0;i<count;i++)
		{const p=sections+i*40,start=b.readUInt32LE(p+12),size=b.readUInt32LE(p+16);
			if(rva>=start&&rva<start+size)return b.readUInt32LE(p+20)+rva-start;}
		assert.fail("RVA outside PE section");
	};
	const cli=file(b.readUInt32LE(opt+96+14*8)),meta=file(b.readUInt32LE(cli+8));assert.equal(b.toString("ascii",meta,meta+4),"BSJB");
	let s=align(meta+16+b.readUInt32LE(meta+12));const streams=b.readUInt16LE(s+2);s+=4;let guids=0;
	for(let i=0;i<streams;i++)
	{
		const offset=b.readUInt32LE(s),size=b.readUInt32LE(s+4),end=b.indexOf(0,s+8);assert.ok(end>=s+8&&end<s+40);
		if(b.toString("ascii",s+8,end)==="#GUID")
		{assert.equal(size,16,"expected only the module version identifier");b.fill(0,meta+offset,meta+offset+size);guids++;}
		s=align(end+1);
	}
	assert.equal(guids,1);b.fill(0,pe+8,pe+12); // COFF timestamp of the deterministic build
	for(const encoding of ["ascii","utf16le"])
	{
		const needle=Buffer.from(rev,encoding),first=b.indexOf(needle);assert.ok(first>=0);assert.equal(b.lastIndexOf(needle),first);
		b.fill(0,first,first+needle.length);
	}
	return sha256(b);
}
/**
 * Check the NuGet assembly stamp against the installed client and producer.
 *
 * @param file - Path to the published package.
 * @param product - Immutable product revision under test.
 * @param trace - Recorded launch and application observations.
 */
export async function nugetStampWitness(file,product,trace)
{
	const bytes=await readFile(file);assert.equal(sha256(bytes),trace.archive);
	assert.equal(createHash("sha512").update(bytes).digest("base64"),trace.resolved.archiveSha512);
	const read=p=>execFileSync("unzip",["-p",file,p],{maxBuffer: 1<<20});
	const dll=read(assembly),meta=read(manifest),receipt=read("lean-bridge/package-receipt.json");
	assert.equal(sha256(dll),trace.api);assert.equal(sha256(receipt),trace.receipt);
	const m=JSON.parse(meta),r=JSON.parse(receipt);assert.equal(canonicalJson(m),meta.toString());assert.equal(canonicalJson(r),receipt.toString());
	assert.deepEqual(r.files[manifest],{bytes: meta.length,sha256: sha256(meta)});
	assert.equal(r.compiledProjectionSha256,sha256(meta));
	for(const o of [m,r])assert.deepEqual(o.files[assembly],{bytes: dll.length,sha256: trace.api});
	const normalized=assemblyWithoutRevision(dll,product);for(const o of [m,r])o.files[assembly].sha256=normalized;
	r.compiledProjectionSha256=r.files[manifest].sha256=sum(m);
	return {
		api: trace.api
		, receipt: trace.receipt
		, archive: trace.archive
		, archiveSha512: trace.resolved.archiveSha512
		, normalized: {api: normalized,metadata: sum(m),receipt: sum(r)}};
}
