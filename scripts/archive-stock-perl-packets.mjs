/** Keep the complete checkable per-install evidence compressed for Git, without changing or discarding the source receipts. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {earlierPerlPackets} from "./lib/repaired-perl-packet-builds.mjs";
import {checkPacketBatch,compareStockPacketInstalls,packetRoutes,stockPacketControlPin,unpackStockPerlPackets} from "./lib/stock-perl-packet-batch.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [mode,dir,out,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok(out&&!extra.length&&(repair||mode==="--control"));
const groups=[];for(const [suite,route] of packetRoutes){const b=await readFile(join(dir,suite+"-"+route+".json")),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));groups.push(r);}
const batch={scope:"verified-stock-perl-packet-applications",product:repair?workshopPackageProduct:corpusCandidate,groups},old=await earlierPerlPackets();
await checkPacketBatch(old,batch,repair);
if(repair){
	const control=unpackStockPerlPackets(await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-packet-stock-control.json.gz",import.meta.url)),stockPacketControlPin);
	await checkPacketBatch(old,control,false);groups.forEach((r,i)=>compareStockPacketInstalls(control.groups[i],r));
}
const plain=canonicalJson(batch),raw=gzipSync(plain,{level:9});assert.deepEqual(unpackStockPerlPackets(raw,sha256(raw)),batch);
await writeFile(out,raw,{flag:"wx"});console.log("Verified 48 stock CPAN installs;",Buffer.byteLength(plain),"bytes compressed to",raw.length,"SHA-256",sha256(raw));
