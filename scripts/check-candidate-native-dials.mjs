/** @file Test a trusted pair of C and C++ Dials handoffs; exit 2 for observed deployment failures. */
import assert from "node:assert/strict";
import {lstat,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeDialsTrial} from "./lib/candidate-native-dials-trial.mjs";
import {nativeDialsCallers,nativeDialsVerdict} from "./lib/candidate-native-dials-verdict.mjs";

const [root,cPin,cppPin,out,flag,...extra]=process.argv.slice(2);assert.ok(root&&out&&!extra.length&&[undefined,"--occupied-origin"].includes(flag),"Expected build root, C and C++ author.json SHAs, new output file and optional --occupied-origin");
const dir=await realpath(root),pins={c: cPin,cpp: cppPin},builds={},runs={},inodes=new Set();
await assert.rejects(lstat(resolve(out)),{code: "ENOENT"});
for(const target of ["c","cpp"])
{
	const raw=await readFile(join(dir,target,"author.json"));assert.equal(sha256(raw),pins[target]);
	const author=JSON.parse(raw);builds[target]=author;assert.deepEqual(author.rows.first,author.rows.second);runs[target]={};
	const caller=await readFile(new URL("../tests/fixtures/native-immediate-cursor/consumer."+target,import.meta.url));assert.equal(sha256(caller),nativeDialsCallers[target]);
	for(const pass of ["first","second"])for(const route of ["ordinary","reviewed"])
	{
		const handoff=join(dir,target,pass,route),archive=join(handoff,"archives/dials-1.0.0-"+target+".tar.gz");assert.equal(await realpath(archive),archive);
		const stat=await lstat(archive,{bigint: true}),id=stat.dev+":"+stat.ino;assert.ok(stat.isFile()&&stat.nlink===1n&&!inodes.has(id));inodes.add(id);
		const row=await nativeDialsTrial(handoff,author.rows[pass][route],target,caller,flag==="--occupied-origin");
		(runs[target][pass]??={})[route]=row;
		console.log([target,pass,route,"installed pkg/config",row.installed.pkg.exit,row.installed.config.exit,"moved pkg/config",row.relocated.pkg.exit,row.relocated.config.exit].join(" "));
	}
}
const result=nativeDialsVerdict(builds,runs,flag==="--occupied-origin");
await writeFile(resolve(out),canonicalJson({schemaVersion: 1,scope: "native-synchronous-cursor-deployment",builds,runs,...result}),{flag: "wx"});
if(result.status==="blocked")process.exitCode=2;
