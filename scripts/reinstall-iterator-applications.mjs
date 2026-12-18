/** @file Install each verified iterator SDK alone in an offline consumer; execute the original cursor programs, including their failure controls. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {isBuiltin} from "node:module";
import {copyFile,link,mkdir,mkdtemp,open,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {rollup,VERSION} from "rollup";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {signatureImage} from "./lib/repaired-signature-applications.mjs";
import {checkIteratorCompiles,iteratorControl} from "./lib/repaired-iterator-compiles.mjs";
const [stage,out,...rest]=process.argv.slice(2);assert.ok(stage&&out&&!rest.length);const root=await realpath(stage),old=await iteratorControl();
const raw=await readFile(join(root,"producer.json")),cert=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(cert));
if(cert.candidate===old.candidate)assert.deepEqual(cert,old);else
{
	assert.deepEqual([cert.candidate,cert.verifier,cert.hosted.run,cert.hosted.job],["f3376a057d6bef9e0a88ea157d7e21c4245dfcf9","89615cc1b5868b92012eaea469d014b9dbcbc165",49059792837,150908398668]);
	assert.equal(checkIteratorCompiles(cert.authors,cert.installations,old),cert.captureHash);
}
const repo=fileURLToPath(new URL("..",import.meta.url)),git=p=>execFileSync("git",["-C",repo,"show",cert.candidate+":"+p]);
const digest=v=>sha256(canonicalJson(v)),cpu=process.env.LEAN_BRIDGE_NATIVE_REPLAY_CPU;assert.ok(cpu&&/^\d+$/u.test(cpu));assert.equal(VERSION,"4.62.4");
const bundle=await rollup({
	input: fileURLToPath(new URL("./stock-iterator-client.mjs",import.meta.url))
	, external: isBuiltin
	, treeshake: {moduleSideEffects: false}
	, plugins: [{name: "read-project-json"
		, /**
		 * Convert project JSON modules to JavaScript for the isolated installer.
		 *
		 * @param text - Original module content.
		 * @param id - Module identifier.
		 */
		transform(text,id){if(id.endsWith(".json"))return {code: "export default "+JSON.stringify(JSON.parse(text))+";",map: null};}}]
	// The source modules also export unrelated fixture builders. Only the emitted consumer code is shipped;
	// the check below rejects any non-builtin import left in that code.
	, /**
	 * Forward bundler warnings except the known dependency diagnostics.
	 *
	 * @param w - Rollup warning.
	 * @param warn - Default warning handler.
	 */
	onwarn(w,warn){if(!["CIRCULAR_DEPENDENCY","UNRESOLVED_IMPORT"].includes(w.code))warn(w);}});
let observer;try
{const {output}=await bundle.generate({format: "es",inlineDynamicImports: true});assert.equal(output.length,1);
	const [chunk]=output;assert.equal(chunk.type,"chunk");assert.ok(chunk.imports.every(isBuiltin)&&!chunk.dynamicImports.length);observer=chunk.code;
}finally
{await bundle.close();}
const records=[],wasmHash="ab280f26f95e2769d36a2f0bd8d5fa46f35a2b699010c00dd0214118cf7dc30f";
for(const row of cert.installations)
{
	const {route,target}=row,wit=target==="wit-wasi",home=join(root,target),handoff=join(home,route);
	const b=await readFile(join(home,"author.json")),author=JSON.parse(b);assert.equal(sha256(b),cert.pins[target+"/author.json"]);assert.equal(author.candidate,cert.candidate);
	const ref=author.rows.first[route];assert.deepEqual(ref,author.rows.second[route]);assert.deepEqual(ref,{archive: row.archive.sha256,receipt: row.receipt,tree: row.tree,binding: row.binding});
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,row.receipt);assert.equal(receipt.packages.length,1);assert.deepEqual(receipt.packages[0].artifacts,[row.archive]);
	const caller=git("tests/fixtures/"+(wit?"wit-sync-io/cursor.c":"native-immediate-cursor/consumer."+target));assert.equal(sha256(caller),row.caller);
	const scratch=await mkdtemp(join(tmpdir(),"stock-iterator-"));
	try
	{
		await mkdir(join(scratch,"handoff/archives"),{recursive: true});
		for(const n of ["package-set-receipt.json","package-set-receipt.json.sha256",row.archive.path])
		{
			const p=join(handoff,n),q=join(scratch,"handoff",n);try
			{await link(p,q);}catch(e)
			{if(e.code!=="EXDEV")throw e;await copyFile(p,q);}
		}
		if(wit)
		{const tool=await realpath(process.env.LEAN_BRIDGE_WASM_TOOLS??"/usr/local/bin/wasm-tools");assert.equal(sha256(await readFile(tool)),wasmHash);await copyFile(tool,join(scratch,"wasm-tools"));}
		await writeFile(join(scratch,"caller"),caller);await writeFile(join(scratch,"observer.mjs"),observer);
		await writeFile(join(scratch,"request.json"),canonicalJson({target,route,ref,review: author.review,callerHash: row.caller,wasmHash: wit?wasmHash:null}));
		execFileSync("tar",["-cf","payload.tar","handoff","request.json","caller","observer.mjs",...wit?["wasm-tools"]:[]],{cwd: scratch});
		const f=await open(join(scratch,"payload.tar"));let trace;
		try
		{trace=JSON.parse(runCleanStockApplication("docker",[
			"run"
			, "--rm"
			, "--pull=never"
			, "-i"
			, "--network=none"
			, "--read-only"
			, "--user"
			, "65534:65534"
			, "--cap-drop=ALL"
			, "--security-opt=no-new-privileges"
			, "--cpus=1"
			, "--cpu-shares=64"
			, "--cpuset-cpus="+cpu
			, "--memory=1536m"
			, "--tmpfs"
			, "/tmp:rw,exec,size=900m,mode=1777"
			, "--workdir"
			, "/tmp"
			, "--entrypoint"
			, "/bin/sh"
			, signatureImage
			, "-ec"
			, "mkdir /tmp/inputs; tar -xf - -C /tmp/inputs; exec nice -n 15 timeout 300 node /tmp/inputs/observer.mjs"],{stdio: [f.fd,"pipe","pipe"],encoding: "utf8",timeout: 360000,maxBuffer: 2<<20}));}finally
		{await f.close();}
		const hosted=(wit?cert.wit:cert.native[target]).first[route];assert.deepEqual(trace,hosted,"stock iterator deployment differed on "+target+"/"+route);
		records.push({target,route,archive: row.archive,receipt: row.receipt,observation: trace});console.log("Verified stock",target,route,row.archive.sha256);
	}finally
	{await rm(scratch,{recursive: true,force: true});}
}
assert.equal(records.length,6);
const result={schemaVersion: 1,product: cert.candidate,hosted: cert.hosted,producer: sha256(raw),image: signatureImage,observer: sha256(observer),wasmTools: wasmHash,records};
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log("Six installed iterator signatures",digest(result));
