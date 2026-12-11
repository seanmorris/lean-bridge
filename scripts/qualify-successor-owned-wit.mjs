/** @file Run the original ownership acceptance separately per route; test both published SDK discovery methods. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,open,readFile,realpath,rename,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {checkValueTrial} from "./lib/successor-native-values.mjs";
import {inspectOwnedWit,ownedProduct,ownedRoutes,ownedTest,ownedTestSha,ownedTitle,witOwnedReference} from "./lib/successor-wit-owned.mjs";

const [checkout,dest,diagnostic,...extra]=process.argv.slice(2);
assert.ok(dest&&!extra.length&&(!diagnostic||ownedRoutes.includes(diagnostic)),"Expected product checkout, new output directory and optionally one diagnostic route");
const cwd=await realpath(checkout),out=resolve(dest),git=(root,...args)=>execFileSync("git",["-C",root,...args],{encoding: "utf8"}).trim();
const clean=()=>{assert.equal(git(cwd,"rev-parse","HEAD"),ownedProduct);assert.equal(git(cwd,"status","--porcelain","--untracked-files=no"),"");};
clean();const source=await readFile(join(cwd,ownedTest));assert.equal(sha256(source),ownedTestSha);
const read=p=>execFileSync("git",["-C",cwd,"show",ownedProduct+":"+p]),verifier=git(fileURLToPath(new URL("..",import.meta.url)),"rev-parse","HEAD");
const refs=await witOwnedReference(),trials=[],roots=[],rows=[];await mkdir(out);
const retain=async (from,to)=>{
	try
	{await rename(from,to);}
	catch(error)
	{
		if(error.code!=="EXDEV")throw error;
		await cp(from,to,{recursive: true,force: false,errorOnExist: true});
	}
};
for(const pass of diagnostic?["first"]:["first","second"])
	for(const prior of refs.filter(r=>!diagnostic||r.route===diagnostic))
	{
		const {route}=prior,folder=join(out,pass,route),root=await mkdtemp(join(tmpdir(),"owned-wit-")),staged=join(root,ownedTest);
		await mkdir(folder,{recursive: true});
		try
		{
			const id=sha256(root);roots.push(id);console.log("Owned WIT",pass,route,"started",id);
			await mkdir(dirname(staged));await writeFile(staged,source,{flag: "wx"});
			await symlink(join(cwd,"tests/fixtures"),join(root,"tests/fixtures"));
			for(const p of ["scripts","schema","config"])await symlink(join(cwd,p),join(root,p));
			for(const [,p] of source.toString().matchAll(/from "(\.\.?\/[a-z0-9/.-]+\.mjs)"/gu))
			{
				const path=resolve(dirname(staged),p),original=resolve(cwd,"tests",p);await mkdir(dirname(path),{recursive: true});
				if(p==="../src/build/canonical-build.mjs")
					await writeFile(path,'import {buildCanonicalProject as build} from '+JSON.stringify(pathToFileURL(original).href)+'; export const buildCanonicalProject=o=>build({...o,cache:{policy:"off",directory:null}});');
				else await symlink(original,path);
			}
			const tap=join(folder,"run.tap"),log=await open(tap,"wx");
			try
			{
				const env={...process.env,TMPDIR: root,LEAN_BRIDGE_OWNED_CHECKED_RECORD_MANAGED_TEST: "1",LEAN_BRIDGE_OWNED_CHECKED_RECORD_MANAGED_GROUPS: "wit",LEAN_BRIDGE_OWNED_CHECKED_RECORD_MANAGED_ROUTES: route};
				execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+ownedTitle(route)+"$",staged],{cwd: root,env,stdio: ["ignore",log.fd,log.fd]});
			}
			catch(error)
			{console.error((await readFile(tap,"utf8")).slice(-6500));throw error;}
			finally
			{await log.close();}
			const built=join(root,"build/owned-checked-record-managed-packaging");await retain(join(built,"wit.json"),join(folder,"report.json"));
			await retain(join(built,"evidence/wit",route,"handoff"),join(folder,"handoff"));
			const {row,archive,caller,providers}=await inspectOwnedWit(folder,prior,read);
			const trial=await callbackSdkMove(row,archive,caller,{});checkValueTrial(trial,row,"owned-wit",providers);
			if(!diagnostic)assert.equal(row.glibc,"2.38");
			trials.push({pass,route,trial});
			if(pass==="first")rows.push(row);
			else
			{
				assert.deepEqual(row,rows[ownedRoutes.indexOf(route)],"Independent build mismatch: "+route);
				// The second archive was opened, installed, moved and byte-compared on its own.
				await rm(join(folder,"handoff/archives",basename(row.archive.path)));
			}
			clean();console.log("Owned WIT",pass,route,"verified",sha256(canonicalJson({row,trial})));
		}
		finally
		{await rm(root,{recursive: true,force: true});}
	}
if(!diagnostic)
{
	assert.equal(new Set(roots).size,8);assert.equal(new Set(rows.map(v=>v.archive.sha256)).size,4);
	const bytes=canonicalJson({product: ownedProduct,verifier,test: ownedTestSha,roots,rows,trials});
	await writeFile(join(out,"comparison.json"),bytes,{flag: "wx"});console.log("Owned WIT paired",sha256(bytes));
}
