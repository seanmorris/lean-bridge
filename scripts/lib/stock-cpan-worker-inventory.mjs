/** @file Preserve the complete stock CPAN installation and raw installer metadata when auditing fresh worker-pair replays. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const metadataPath=path=>/(?:^|\/)\.packlist$/u.test(path)||path.includes("/.meta/")||path.endsWith("/perllocal.pod");
const checkedTarget=(metadata,files)=>{
	assert.equal(typeof metadata.target,"string");const provided=metadata.provides?.[metadata.target];assert.ok(provided&&typeof provided.file==="string"&&provided.file.startsWith("lib/"));assert.ok(Object.hasOwn(files,"lib/perl5/"+provided.file.slice(4)),"cpanm target must name an actually installed provided module");const rest=structuredClone(metadata);delete rest.target;return rest;
};
const checkedPod=inventory=>{
	const path=Object.keys(inventory.metadata).find(p=>p.endsWith("/perllocal.pod"));assert.ok(path);let headers=0,prefixes=0;const text=inventory.metadata[path].replace(/^=head2 ((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [ \d]\d \d\d:\d\d:\d\d \d{4}): (C<Module> L<LeanBridge::(?:Runtime|Workshop|Peer)\|LeanBridge::(?:Runtime|Workshop|Peer)>)/gmu,(_,time,module)=>{
		assert.ok(Number.isFinite(Date.parse(time+" UTC")));headers++;return "=head2 <installation-time>: "+module;
	}).replace(/^C<installed into: ([^>]+)>$/gmu,(_,installed)=>{assert.equal(installed,inventory.prefix+"/lib/perl5");prefixes++;return "C<installed into: <installed-prefix>/lib/perl5>";});assert.equal(headers,3);assert.equal(prefixes,3);assert.equal((text.match(/^=head2 /gmu)??[]).length,3);return text;
};
/**
 * Retain installer metadata verbatim, alongside the already measured complete installed-file index.
 *
 * @param prefix - Actual private application prefix used by stock cpanm.
 * @param files - Complete post-installation file inventory, not just LeanBridge's payload files.
 */
export async function captureStockCpanWorkerInventory(prefix,files)
{
	const metadata={};for(const [path,record]of Object.entries(files))if(metadataPath(path))
	{
		assert.ok(record.bytes<=1<<20,"bounded installer metadata");const raw=await readFile(join(prefix,path));assert.deepEqual({bytes: raw.length,sha256: sha256(raw)},record);assert.equal(Buffer.from(raw.toString("utf8")).compare(raw),0);metadata[path]=raw.toString("utf8");
	}
	const result={prefix,files,metadata};checkStockCpanWorkerInventory(result,sha256(canonicalJson(files)));return result;
}
/**
 * Authenticate the raw metadata against every file digest; a directory digest alone cannot explain nondeterminism.
 *
 * @param inventory - Full independently observed prefix, file index and unmodified metadata text.
 * @param digest - The directory snapshot recorded by the original worker checks.
 */
export function checkStockCpanWorkerInventory(inventory,digest)
{
	assert.deepEqual(Object.keys(inventory).sort(),["files","metadata","prefix"]);assert.match(inventory.prefix,/^\/tmp\/stock-cpan-workers-[A-Za-z0-9]+\/app\/prefix$/u);assert.equal(sha256(canonicalJson(inventory.files)),digest);
	assert.ok(Object.keys(inventory.files).length>0);for(const [path,record]of Object.entries(inventory.files))
	{
		assert.ok(!path.startsWith("/")&&!path.split("/").some(p=>["",".",".."].includes(p)));assert.deepEqual(Object.keys(record).sort(),["bytes","sha256"]);assert.ok(Number.isSafeInteger(record.bytes)&&record.bytes>=0);assert.match(record.sha256,/^[a-f0-9]{64}$/u);
	}
	assert.deepEqual(Object.keys(inventory.metadata).sort(),Object.keys(inventory.files).filter(metadataPath).sort());for(const [path,text]of Object.entries(inventory.metadata))
	{
		assert.equal(typeof text,"string");assert.deepEqual({bytes: Buffer.byteLength(text),sha256: sha256(text)},inventory.files[path]);
		if(path.endsWith("/.packlist"))for(const line of text.split("\n").filter(Boolean))
		{assert.ok(line.startsWith(inventory.prefix+"/"),"packlist entry escaped the actual installation");assert.ok(Object.hasOwn(inventory.files,line.slice(inventory.prefix.length+1)),"packlist entry has no installed file");}
	}
	return inventory;
}
/**
 * Compare repeated installations without hiding an unclassified payload or metadata change.
 * Classify exact installer prefixes/times, JSON ordering and source-defined cpanm selection of an installed provided module.
 *
 * @param left - First full capture of identical prepared releases.
 * @param right - Independent fresh installation of those same releases.
 */
export function compareStockCpanWorkerInventories(left,right)
{
	for(const v of [left,right])checkStockCpanWorkerInventory(v,sha256(canonicalJson(v.files)));assert.deepEqual(Object.keys(left.files).sort(),Object.keys(right.files).sort());const differences=[];
	for(const path of Object.keys(left.files))
	{
		if(canonicalJson(left.files[path])===canonicalJson(right.files[path]))continue;assert.ok(metadataPath(path),"unclassified installed payload difference: "+path);const a=left.metadata[path],b=right.metadata[path];let kind;
		if(path.endsWith("/.packlist"))
		{assert.deepEqual(a.replaceAll(left.prefix+"/","<installed-prefix>/").split("\n").sort(),b.replaceAll(right.prefix+"/","<installed-prefix>/").split("\n").sort());kind="checked-install-prefix";}
		else if(path.endsWith(".json"))
		{
			const first=JSON.parse(a),second=JSON.parse(b);if(first.target!==second.target)
			{assert.ok(path.endsWith("/install.json"));assert.deepEqual(checkedTarget(first,left.files),checkedTarget(second,right.files));kind="checked-cpan-provides-target";}
			else
			{assert.deepEqual(first,second);kind="json-key-order";}
		}
		else if(path.endsWith("/perllocal.pod"))
		{assert.equal(checkedPod(left),checkedPod(right));kind="checked-install-prefix-and-time";}
		else assert.fail("unclassified installer metadata difference: "+path);
		differences.push({path,kind,before: left.files[path],after: right.files[path]});
	}
	return differences;
}
