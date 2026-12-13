/** Observe the actual compiler call made by the unchanged C or C++ variant consumer test. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {variantAuthor,verifiedVariantPositions} from "./successor-variant-sdk.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
export async function originalVariantBuilds(){
	const b=await readFile(new URL("../../docs/evidence/successor-c601940/native-variant-fields-hosted.json",import.meta.url));
	assert.equal(sha256(b),"c3acde6cb976fcbc50fae59e9d28c748c62719d2f38894dc85660d0d50a20969");
	const old=JSON.parse(b);assert.equal((await verifiedVariantPositions(old)).length,4);return old;
}
export function checkVariantCapture(pass,row,c,seen){
	const {host,group,path}=row,{cfg,review}=variantAuthor(group,path);
	assert.deepEqual(c,{pass,product:workshopPackageProduct,host,group,path,author:c.author,output:c.output,targets:[host],cache:{policy:"off",directory:null},
		config:hash(cfg),review:path==="reviewed-ir"?hash(review):null,tree:row.tree,model:row.model,binding:row.binding,receipt:row.receipt,archive:row.archive});
	for(const key of [c.author,c.output]){assert.match(key,/^[a-f0-9]{64}$/u);assert.ok(!seen.has(key),"reused variant build root");seen.add(key);}
}
export function checkVariantProjection(built,receipt,host){
	assert.equal(receipt.packages.length,1);const [p]=receipt.packages;
	assert.deepEqual([p.ecosystem,p.target,p.profile,p.artifacts.length,p.role,p.runtimeDelivery,p.requires],[host,host,"native-library-v1",1,"component","embedded",[]]);
	const [{path,bytes,sha256}]=p.artifacts,archive="variants-1.0.0-"+host+".tar.gz";assert.equal(path,"archives/"+archive);
	assert.deepEqual(built.packages,[{name:p.name,version:p.version,archive,bytes,sha256,compilerAccess:false}]);
	assert.equal(built.nativeRuntimeIdentity,p.runtimeIdentity);return p;
}
export async function observeVariantBuild(build,options,host,folder,pass){
	assert.deepEqual([options.targets,options.cache],[[host],{policy:"off",directory:null}]);
	const built=await build(options);assert.deepEqual([built.project,built.output,built.targets],[await realpath(options.projectRoot),await realpath(options.outputRoot),[host]]);
	const bytes=await readFile(join(built.output,"native/component/model.json")),model=JSON.parse(bytes);
	const group=host==="cpp"?"cpp":model.exports.some(d=>d.name==="Variants.echo_scalars")?"gmp":"plain",reviewed=model.sourceIdentity.reviewedBindingIr,path=reviewed?"reviewed-ir":"ordinary-source";
	const {cfg,review}=variantAuthor(group,path),source=await readFile(join(built.project,"lean-bridge.exports.json"));
	assert.equal(source.toString(),canonicalJson(cfg));
	if(reviewed)assert.deepEqual(await readFile(join(built.project,reviewed.path),"utf8"),canonicalJson(review));
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath:join(built.output,"package-set-receipt.json")});
	const p=checkVariantProjection(built,receipt,host);assert.deepEqual([model.bindingIrSha256,receipt.source.treeSha256],[built.bindingIrSha256,model.sourceIdentity.sourceTreeSha256]);
	const c={pass,product:workshopPackageProduct,host,group,path,author:sha256(built.project),output:sha256(built.output),targets:built.targets,cache:options.cache,
		config:sha256(source),review:reviewed?sha256(reviewed.source):null,tree:model.sourceIdentity.sourceTreeSha256,model:sha256(bytes),binding:built.bindingIrSha256,receipt:result.receiptSha256,archive:p.artifacts[0]};
	await writeFile(join(folder,group+"-"+path+"-build.json"),canonicalJson(c),{flag:"wx"});return built;
}
