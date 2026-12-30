/** Record already verified package bytes and their source notice, never intermediate builds. */
import {readVerifiedPackageSetReceipt} from "../../../../../src/release/package-set-receipt.mjs";
import {existsSync,copyFileSync,mkdirSync} from "node:fs";
import {resolve,join,basename} from "node:path";
import assert from "node:assert/strict";
const [where,name]=process.argv.slice(2);
const base=resolve(where);
const release=join(base,"pkg-"+name);
const dir=existsSync(join(release,"package-set-receipt.json"))?release:join(release,"packages/npm");
const dest=join(base,"archives",name);
const receiptPath=join(dir,"package-set-receipt.json");
const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath});
mkdirSync(dest,{recursive:true});
mkdirSync(join(base,"receipts"),{recursive:true});
copyFileSync(receiptPath,join(base,"receipts",name+".json"));
copyFileSync(join(base,name,"LICENSE"),join(dest,"LICENSE"));
for(const item of receipt.packages){
    assert.equal(item.artifacts.length,1);
    const archive=item.artifacts[0];
    const file=basename(archive.path);
    assert.ok(file.endsWith(".tgz")||file.endsWith(".whl"),file);
    copyFileSync(join(dir,archive.path),join(dest,file));
    console.log(name,file,archive.bytes,archive.sha256);
}
console.log("verified", result.receiptSha256);
