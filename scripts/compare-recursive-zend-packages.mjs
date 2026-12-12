/** Compare every shipped file in both exact recursive Zend publications (and both hosted builds per route). */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {readClosedPackageZip} from "../tests/helpers/closed-package-zip.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
const [out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const uploads=[
	{run:48249962889,id:16259001986,bytes:17469882,digest:"sha256:a9dccdbb25d30d6d97619d7159589620dd22764d1b1838a014ffde27aefaccb4",comparison:"2a04b5d6f58f34f551da9ef0d7d386933eb4a18a62a23c58ee24a4d25d7ee24b"},
	{run:49039832605,id:16645470481,bytes:17478918,digest:"sha256:96909f9d3c051f821058472b49caaf8d0c2f7ee7b755b8711806dfbffed295ba",comparison:"3f18fa68379201acd2696e44d8c57cf94edf1dd0a07b792b2ddb1c5b3bbad1bf"}
];
const sets=[];
for(const pin of uploads){
	const a=JSON.parse(corpusApi("artifacts/"+pin.id));assert.deepEqual([a.workflow_run.id,a.id,a.size_in_bytes,a.digest],[pin.run,pin.id,pin.bytes,pin.digest]);
	sets.push(await withBoundedCandidateArchive(a,null,64,async dir=>{
		const c=await readFile(join(dir,"comparison.json"));assert.equal(sha256(c),pin.comparison);
		const rows={};for(const row of JSON.parse(c).rows){
			const files={};for(const [role,pkg] of Object.entries(row.packages)){
				const path=pass=>join(dir,pass,row.path,"handoff",pkg.archive.path),a=await readFile(path("first")),b=await readFile(path("second"));
				assert.deepEqual(a,b);assert.deepEqual([sha256(a),a.length],[pkg.archive.sha256,pkg.archive.bytes]);
				files[role]=role==="api"?readClosedPackageZip(a):readClosedPackageTarGz(a,{root:"package",maxInput:24<<20,maxBytes:72<<20});
			}
			rows[row.path]=files;
		}
		return rows;
	}));
}
const [old,now]=sets,rows={};
for(const route of ["ordinary-source","reviewed-ir"]){
	const row={};for(const role of ["api","component","runtime"]){
		const a=old[route][role],b=now[route][role],members=[...a.keys()].sort();assert.deepEqual(members,[...b.keys()].sort());
		const changed={},common={};
		for(const n of members){
			const before=a.get(n),after=b.get(n);
			if(before.equals(after)){common[n]=sha256(before);continue;}
			const pair=[sha256(before),sha256(after)];
			if(n.endsWith(".json")){
				const diffs={};
				const walk=(name,x,y)=>{
					if(JSON.stringify(x)===JSON.stringify(y))return;
					if(x&&y&&typeof x==="object"&&typeof y==="object"){
						for(const k of new Set([...Object.keys(x),...Object.keys(y)]))walk(name+"/"+k,x[k],y[k]);
					}else{assert.ok(x!==undefined&&y!==undefined);diffs[name]=[x,y];}
				};
				walk("",JSON.parse(before),JSON.parse(after));changed[n]={pair,diffs};
			}else{
				assert.equal(n,"index.mjs");const scrub=x=>x.toString().replace(/[0-9a-f]{64}/gu,"<sha256>");
				const identity="compiled/php-wasm-component.json",beforeId=sha256(a.get(identity)),afterId=sha256(b.get(identity));
				assert.ok(before.toString().includes(beforeId));assert.equal(before.toString().replaceAll(beforeId,afterId),after.toString());
				assert.equal(scrub(before),scrub(after),"loader changed beyond embedded digests");changed[n]={pair,normalized:sha256(scrub(before))};
			}
		}
		row[role]={unchanged:Object.keys(common).length,unchangedDigest:sha256(canonicalJson(common)),changed};
	}
	rows[route]=row;
}
const output=canonicalJson({schemaVersion:1,scope:"recursive-zend-package-byte-comparison",uploads,rows});
await writeFile(out,output,{flag:"wx"});console.log("Compared recursive Zend originals: "+sha256(output));
