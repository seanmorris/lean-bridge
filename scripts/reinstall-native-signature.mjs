/** Supply a single offline consumer with only the verified SDK, unchanged client, and original rejection probe. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,link,mkdir,mkdtemp,open,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {signatureControl,checkSignatureCaptures} from "./lib/repaired-signature-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {signatureImage,signatureNegative,checkSignatureApplication} from "./lib/repaired-signature-applications.mjs";
const [family,stage,route,profile,out,...rest]=process.argv.slice(2),kind=profile==="wit-wasi"?"wit":"native",cpp=profile==="cpp";
assert.ok(out&&!rest.length&&["c","cpp","wit-wasi"].includes(profile)&&["ordinary","reviewed"].includes(route));
const old=await signatureControl(family),dir=await realpath(stage),bytes=await readFile(join(dir,"producer.json")),cert=JSON.parse(bytes);
if(cert.product===old.product)assert.deepEqual(cert,old);else{
	assert.deepEqual([cert.product,cert.verifier,cert.hosted.run,cert.hosted.job,cert.family],[workshopPackageProduct,"cff98c930313f69936d89a811767d386046ab639",49057311340,150900417436,family]);
	const {hosted,comparison,...c}=cert;assert.equal(comparison,sha256(canonicalJson(c)));assert.equal(c.captureHash,checkSignatureCaptures(c.captures,c.rows,old));assert.deepEqual(c.tests,old.tests);
}
const rows=cert.rows.filter(r=>r.profile===profile&&r.route===route);assert.equal(rows.length,1);const [row]=rows;
const handoff=join(dir,kind+"-"+route,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath:join(handoff,"package-set-receipt.json")});
assert.equal(result.receiptSha256,row.receipt);assert.deepEqual(receipt.packages.find(p=>p.target===profile).artifacts,[row.archive]);
const repo=fileURLToPath(new URL("..",import.meta.url)),git=(p,rev=cert.product)=>execFileSync("git",["-C",repo,"show",rev+":"+p]);
const caller=git("tests/fixtures/"+family+"-consumers/"+profile+"."+(cpp?"cpp":"c"));assert.equal(sha256(caller),row.caller);
const test=git("tests/"+family+"-"+kind+"-installed.test.mjs",cert.product===old.product?old.harness:cert.product);assert.equal(sha256(test),old.tests[kind]);
const image=signatureImage,scratch=await mkdtemp(join(tmpdir(),"lb-stock-signature-"));
try{
	await mkdir(join(scratch,"lib"));
	for(const f of ["reinstall-signature-client.mjs","lib/candidate-callback-sdk-move.mjs","lib/candidate-deployment-digest.mjs"])await copyFile(new URL(f,import.meta.url),join(scratch,f));
	await writeFile(join(scratch,"caller"),caller);await writeFile(join(scratch,"request.json"),canonicalJson({family,row}));
	const negative=signatureNegative(family,profile,test);if(negative!==null)await writeFile(join(scratch,"negative"),negative);
	const cpu=process.env.LEAN_BRIDGE_NATIVE_REPLAY_CPU;assert.ok(cpu&&/^\d+$/u.test(cpu));
	try{await link(join(handoff,row.archive.path),join(scratch,"sdk.tar.gz"));}catch(e){if(e.code!=="EXDEV")throw e;await copyFile(join(handoff,row.archive.path),join(scratch,"sdk.tar.gz"));}
	execFileSync("tar",["-cf","payload.tar","caller","request.json","sdk.tar.gz","reinstall-signature-client.mjs","lib",...(negative!==null?["negative"]:[])],{cwd:scratch});
	const input=await open(join(scratch,"payload.tar"));let stdout;try{stdout=execFileSync("docker",["run","--rm","--pull=never","-i","--network=none","--read-only","--user","65534:65534","--cap-drop=ALL","--security-opt=no-new-privileges",
		"--cpus=1","--cpu-shares=64","--cpuset-cpus="+cpu,"--memory=1536m","--tmpfs","/tmp:rw,exec,size=900m,mode=1777","--workdir","/tmp",
		"--entrypoint","/bin/sh",image,"-ec","mkdir /tmp/inputs; tar -xf - -C /tmp/inputs; exec nice -n 15 timeout 240 node /tmp/inputs/reinstall-signature-client.mjs"],{stdio:[input.fd,"pipe","pipe"],encoding:"utf8",timeout:300000,maxBuffer:2<<20});}finally{await input.close();}
	const application=JSON.parse(stdout);
	const record={schemaVersion:1,family,product:cert.product,hosted:cert.hosted,producer:sha256(bytes),image,application};checkSignatureApplication(family,cert,row,record,test);
	await writeFile(resolve(out),canonicalJson(record),{flag:"wx"});
	console.log("Stock",family,route,profile,"installed and relocated:",row.archive.sha256);
}finally{await rm(scratch,{recursive:true});}
