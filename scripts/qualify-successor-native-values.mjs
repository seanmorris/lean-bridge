/** @file Build the original native value suites twice with no cache; independently exercise both shipped integration methods. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,open,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {inspectValueBuild,nativeValueReference,valuesProduct} from "./lib/successor-native-values.mjs";
import {nativeValueInputs} from "./lib/repaired-native-value-inputs.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,suite,dest,...extra]=process.argv.slice(2),repair=extra.length===1&&extra[0]==="--repair";
assert.ok(dest&&(!extra.length||repair));const product=repair?workshopPackageProduct:valuesProduct;
const ref=await nativeValueReference(suite),cwd=await realpath(checkout),out=resolve(dest),test="tests/native-"+suite+".test.mjs";
const git=(root,...args)=>execFileSync("git",["-C",root,...args],{encoding: "utf8"}).trim();
const clean=()=>{assert.equal(git(cwd,"rev-parse","HEAD"),product);assert.equal(git(cwd,"status","--porcelain","--untracked-files=no"),"");};
clean();const source=await readFile(join(cwd,test));assert.equal(sha256(source),ref.test);
const verifier=git(fileURLToPath(new URL("..",import.meta.url)),"rev-parse","HEAD"),trials=[];let rows;
const inputs=repair?await nativeValueInputs(cwd,suite,ref):null;
if(repair)console.log(suite+" repaired native value inputs "+inputs);
if(dest==="--preflight")
{assert.ok(repair);clean();process.exit(0);}
await mkdir(out);
for(const pass of ["first","second"])
{
	const folder=join(out,pass),scratch=await mkdtemp(join(tmpdir(),"native-values-")),staged=join(scratch,test);
	await mkdir(folder);
	try
	{
		await mkdir(dirname(staged));await writeFile(staged,source,{flag: "wx"});
		for(const [,name] of source.toString().matchAll(/from "(\.\.?\/[a-z0-9/.-]+\.mjs)"/gu))
		{
			const local=resolve(dirname(staged),name),original=resolve(cwd,"tests",name),url=JSON.stringify(pathToFileURL(original).href);
			await mkdir(dirname(local),{recursive: true});
			// No product or caller changes: only retain the original handoff, disable caches, and redirect the final report.
			if(name==="../src/build/canonical-build.mjs")
				await writeFile(local,'import {buildCanonicalProject as build} from '+url+'; export const buildCanonicalProject=o=>build({...o,cache:{policy:"off",directory:null}});');
			else if(name==="./helpers/package-set.mjs")
				await writeFile(local,[
					'import {copyPackageSetHandoff as copy,retainPackageSetEvidence as retain} from '+url+';'
					, 'import {observeJvmHandoff} from '+JSON.stringify(new URL("./lib/candidate-handoff-observer.mjs",import.meta.url).href)+';'
					, 'export async function copyPackageSetHandoff(a,b){const r=await copy(a,b);await observeJvmHandoff(a,b,'+JSON.stringify(folder)+',retain);return r;}'
				].join("\n"));
			else if(name==="./helpers/lake-workspace.mjs")
				await writeFile(local,[
					'import {saveLakeFile as save} from '+url+';import {writeFile} from "node:fs/promises";'
					, 'export const saveLakeFile=(root,file,data)=>root==='+JSON.stringify("build/"+suite)+'&&file==="native.json"?writeFile('+JSON.stringify(join(folder,"report.json"))+',data,{flag:"wx"}):save(root,file,data);'
				].join("\n"));
			else await symlink(original,local);
		}
		const tap=join(folder,"run.tap"),log=await open(tap,"wx"),flag="LEAN_BRIDGE_NATIVE_"+(suite==="collections"?"COLLECTION":"COMPOUND")+"_TEST";
		console.log(suite,pass,"running both installed C/C++ author paths");
		try
		{
			execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",staged],{cwd,env: {...process.env,TMPDIR: scratch,[flag]: "1"},stdio: ["ignore",log.fd,log.fd]});
		}
		catch(error)
		{
			console.error((await readFile(tap,"utf8")).slice(-7500));throw error;
		}
		finally
		{
			await log.close();
		}
		const built=await inspectValueBuild(folder,suite,ref,async ({row,archive,caller,normalize})=>{
			const trial=await callbackSdkMove(row,archive,caller,{normalize});trials.push({pass,path: row.path,profile: row.profile,trial});
			console.log(pass,row.path,row.profile,row.checks,"checks per invocation");return trial;
		});
		if(pass==="first")rows=built;else assert.deepEqual(built,rows,"Independent builds or observed cases differed");clean();
	}
	finally
	{
		await rm(scratch,{recursive: true,force: true});
	}
}
await writeFile(join(out,"comparison.json"),canonicalJson({product,verifier,suite,test: ref.test,rows,trials,...repair?{inputs}:{}}),{flag: "wx"});
