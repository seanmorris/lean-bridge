/** @file Compare every shipped file in two publications of a recursive, nullable or price PHP-Wasm release. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {readClosedPackageZip} from "../tests/helpers/closed-package-zip.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {zendPriceControl} from "./lib/repaired-zend-price-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [out,...extra]=process.argv.slice(2),nullable=extra[0]==="--php-null",prices=extra[0]==="--prices";assert.ok(out);
if(prices)assert.ok(extra.length===2&&extra[1]);else assert.deepEqual(extra,nullable?["--php-null"]:[]);
/**
 * Locate the two price publications for a file-level comparison.
 */
async function priceUploads()
{
	const old=await zendPriceControl(),now=JSON.parse(await readFile(extra[1]));
	assert.deepEqual([now.candidate,now.scope,now.verifier,now.run,now.job,now.attempt,now.conclusion],[workshopPackageProduct,"installed-zend-prices","94b99564c11c0feac481cb774df11d9535414a2a",49055862942,150895653837,1,"success"]);
	return [old,now].map((r,i)=>{const {upload: id,bytes,digest,comparison}=r.pins.original;
		assert.equal(sha256(canonicalJson(r.groups.original)),comparison);return {
			run: r.run,id,bytes,digest,comparison
			, name: (i?"repaired":"candidate")+"-zend-prices-original-"+r.candidate+"-"+r.verifier};});
}
const uploads=prices?await priceUploads():nullable?[
	{run: 48154452221,id: 16214773116,bytes: 4857950,digest: "sha256:0946a82ff7c99e9fb243b0f5cc2d26504ccf1155d7480076a9f2704f5329a647",comparison: "fb3639ada9a3e61e0cef59c6bf408fad7ba9915d0b046c35c2e17c4fe9f4174e"}
	, {run: 49048156323,id: 16649120928,bytes: 4862018,digest: "sha256:5ee663bcc0ca25e07f60d6386fe48dca56cf635b0c6496e56cfff9cb5f9c9d61",comparison: "e609e72da6e177f868261b66cebbc5d4d82f0fac99dad97b4f69b8e355f6aa2d"}
]:[
	{run: 48249962889,id: 16259001986,bytes: 17469882,digest: "sha256:a9dccdbb25d30d6d97619d7159589620dd22764d1b1838a014ffde27aefaccb4",comparison: "2a04b5d6f58f34f551da9ef0d7d386933eb4a18a62a23c58ee24a4d25d7ee24b"}
	, {run: 49039832605,id: 16645470481,bytes: 17478918,digest: "sha256:96909f9d3c051f821058472b49caaf8d0c2f7ee7b755b8711806dfbffed295ba",comparison: "3f18fa68379201acd2696e44d8c57cf94edf1dd0a07b792b2ddb1c5b3bbad1bf"}
];
const sets=[];
for(const pin of uploads)
{
	const a=JSON.parse(corpusApi("artifacts/"+pin.id));assert.deepEqual([a.workflow_run.id,a.id,a.size_in_bytes,a.digest],[pin.run,pin.id,pin.bytes,pin.digest]);
	if(prices)assert.equal(a.name,pin.name);
	sets.push(await withBoundedCandidateArchive(a,null,64,async dir=>{
		const c=await readFile(join(dir,"comparison.json"));assert.equal(sha256(c),pin.comparison);
		const comparison=JSON.parse(c),rows={};
		if(prices)
{
			assert.deepEqual(comparison.records.first.rows,comparison.records.second.rows);
			for(const [route,key] of [["ordinary","ordinary-source"],["reviewed","reviewed-ir"]])
{
				const row=comparison.records.first.rows[route],files={},base=pass=>join(dir,pass,route);
				for(const pass of ["first","second"])
{const {result}=await readVerifiedPackageSetReceipt({receiptPath: join(base(pass),"package-set-receipt.json")});assert.equal(result.receiptSha256,row.receipt);assert.equal(result.archives,3);}
				for(const a of row.archives)
{assert.equal(a.archive.split("/").length,1);
					const path=pass=>join(base(pass),"packages/php-wasm/archives",a.archive),b=await readFile(path("first"));assert.deepEqual(b,await readFile(path("second")));assert.deepEqual([b.length,sha256(b)],[a.bytes,a.sha256]);
					files[a.role]=a.role==="api"?readClosedPackageZip(b):readClosedPackageTarGz(b,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
}rows[key]=files;
}return rows;
}
		if(nullable)
{
			assert.deepEqual(comparison.records.map(b=>b.pass),["first","second"]);const [one,two]=comparison.records;assert.deepEqual(one.facts,two.facts);
			for(const fact of one.facts)
{
				const files={};for(const {role,artifacts} of fact.packages)
{assert.equal(artifacts.length,1);const [a]=artifacts,b=await readFile(join(dir,"packages",fact.route,a.path));
					assert.deepEqual([b.length,sha256(b)],[a.bytes,a.sha256]);files[role]=role==="api"?readClosedPackageZip(b):readClosedPackageTarGz(b,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
}rows[fact.route]=files;
}return rows;
}
		for(const row of comparison.rows)
{
			const files={};for(const [role,pkg] of Object.entries(row.packages))
{
				const path=pass=>join(dir,pass,row.path,"handoff",pkg.archive.path),a=await readFile(path("first")),b=await readFile(path("second"));
				assert.deepEqual(a,b);assert.deepEqual([sha256(a),a.length],[pkg.archive.sha256,pkg.archive.bytes]);
				files[role]=role==="api"?readClosedPackageZip(a):readClosedPackageTarGz(a,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
}
			rows[row.path]=files;
}
		return rows;
	}));
}
const [old,now]=sets,rows={};
for(const route of ["ordinary-source","reviewed-ir"])
{
	const row={};for(const role of ["api","component","runtime"])
	{
		const a=old[route][role],b=now[route][role],members=[...a.keys()].sort();assert.deepEqual(members,[...b.keys()].sort());
		const changed={},common={};
		for(const n of members)
		{
			const before=a.get(n),after=b.get(n);
			if(before.equals(after))
			{common[n]=sha256(before);continue;}
			const pair=[sha256(before),sha256(after)];
			if(n.endsWith(".json"))
			{
				const diffs={};
				const walk=(name,x,y)=>{
					if(JSON.stringify(x)===JSON.stringify(y))return;
					if(x&&y&&typeof x==="object"&&typeof y==="object")
					{
						for(const k of new Set([...Object.keys(x),...Object.keys(y)]))walk(name+"/"+k,x[k],y[k]);
					}else
					{assert.ok(x!==undefined&&y!==undefined);diffs[name]=[x,y];}
				};
				walk("",JSON.parse(before),JSON.parse(after));changed[n]={pair,diffs};
			}else
			{
				assert.equal(n,"index.mjs");const scrub=x=>x.toString().replace(/[0-9a-f]{64}/gu,"<sha256>");
				const identity="compiled/php-wasm-component.json",beforeId=sha256(a.get(identity)),afterId=sha256(b.get(identity));
				assert.ok(before.toString().includes(beforeId));assert.equal(before.toString().replaceAll(beforeId,afterId),after.toString());
				assert.equal(scrub(before),scrub(after),"loader changed beyond embedded digests");changed[n]={pair,normalized: sha256(scrub(before))};
			}
		}
		row[role]={unchanged: Object.keys(common).length,unchangedDigest: sha256(canonicalJson(common)),changed};
	}
	rows[route]=row;
}
const output=canonicalJson({schemaVersion: 1,scope: prices?"zend-price-package-byte-comparison":nullable?"php-null-package-byte-comparison":"recursive-zend-package-byte-comparison",uploads,rows});
await writeFile(out,output,{flag: "wx"});console.log("Compared "+(prices?"price":nullable?"nullable":"recursive")+" Zend originals: "+sha256(output));
