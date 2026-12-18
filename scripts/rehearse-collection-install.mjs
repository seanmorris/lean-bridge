/** @file Run both named installs on authenticated earlier archives before qualifying a repaired upload. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {collectionReceiptPins,successorCollectionPositions} from "./lib/successor-collection-receipts.mjs";
import {reinstallCollectionClient} from "./lib/repaired-collection-installs.mjs";
const keepDeployment=process.argv[2]==="--keep-deployment";
const [host,out,saved,...extra]=process.argv.slice(keepDeployment?3:2);assert.ok(Object.hasOwn(collectionReceiptPins,host)&&out&&!extra.length);
if(keepDeployment)assert.equal(host,"dotnet");
const raw=await readFile(new URL("../docs/evidence/successor-c601940/"+host+"-collections-hosted.json",import.meta.url)),r=JSON.parse(raw),[parent,run,,upload,bytes,digest]=collectionReceiptPins[host];
assert.equal(sha256(raw),parent);assert.equal(successorCollectionPositions(host,r).length,42);
const file=p=>execFileSync("git",["show",r.product+":"+p]);
const a=JSON.parse(corpusApi("artifacts/"+upload));assert.deepEqual([a.id,a.workflow_run.id,a.size_in_bytes,a.digest,a.expired],[upload,run,bytes,digest,false]);
await withBoundedCandidateArchive(a,saved,256,async root=>{
	const named=[];
	for(const row of r.routes)named.push(await reinstallCollectionClient(host,row,join(root,"first",row.path),file,keepDeployment));
	const b=canonicalJson({scope: "historical-collection-"+host+"-installs",parent,product: r.product,named});await writeFile(out,b,{flag: "wx"});console.log("Control: "+sha256(b));
});
