/** @file Build original WIT SDKs with cache off in two independent roots, retaining the exact tested handoffs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,open,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {selectWitProduct,witRoutes,witReference,publicWitCaller} from "./lib/successor-wit-fixtures.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,suite,dest,...extra]=process.argv.slice(2);assert.ok(dest && !extra.length,"Expected checkout, WIT suite and new destination");
const witProduct=selectWitProduct(process.env.LEAN_BRIDGE_WIT_EVIDENCE_REVISION);
const repair=witProduct===workshopPackageProduct;
const cwd=await realpath(checkout),out=resolve(dest),git=(...args)=>execFileSync("git",["-C",cwd,...args],{encoding: "utf8"}).trim();
const clean=()=>{assert.equal(git("rev-parse","HEAD"),witProduct);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};
clean();const ref=await witReference(suite),[,,flag,title]=ref.options;
const relative="tests/"+suite+".test.mjs",source=await readFile(join(cwd,relative)),test=sha256(source),key="LEAN_BRIDGE_WIT_"+flag;
// Only the structured test changed: realpath the selected SDK alias and accept a report destination.
assert.equal(test,suite==="wit-structured-callables"?"07979810765e91bc60fbf48545c4aaade051924957acd6865bf42815d7c0363e":ref.original.test);
const rows=[],url=p=>JSON.stringify(pathToFileURL(join(cwd,p)).href);
await mkdir(out);
for(const pass of ["first","second"])
{
	const dir=join(out,pass),scratch=await mkdtemp(join(tmpdir(),"wit-qualify-"));await mkdir(dir);
	try
	{
		const staged=join(scratch,relative);await mkdir(dirname(staged));await writeFile(staged,source,{flag: "wx"});
		for(const [,rel] of source.toString().matchAll(/from "(\.\.?\/[a-z0-9/.-]+\.mjs)"/gu))
		{
			const linked=resolve(dirname(staged),rel),original=resolve(cwd,"tests",rel);
			await mkdir(dirname(linked),{recursive: true});
			if(rel==="../src/build/canonical-build.mjs")
				await writeFile(linked,'import {buildCanonicalProject as build} from '+url("src/build/canonical-build.mjs")+';\nexport const buildCanonicalProject=o=>build({...o,cache:{policy:"off",directory:null}});\n');
			else if(rel==="./helpers/package-set.mjs")
				await writeFile(linked,[
					'import {copyPackageSetHandoff as copy,retainPackageSetEvidence as retain} from '+url("tests/helpers/package-set.mjs")+';'
					, 'import {observeJvmHandoff} from '+JSON.stringify(new URL("./lib/candidate-handoff-observer.mjs",import.meta.url).href)+';'
					, 'export async function copyPackageSetHandoff(source,dest){const r=await copy(source,dest);await observeJvmHandoff(source,dest,'+JSON.stringify(dir)+',retain);return r;}'
				].join("\n"));
			else await symlink(original,linked);
		}
		const tap=join(dir,"run.tap"),report=join(dir,"report.json"),log=await open(tap,"wx");
		console.log(suite,pass,"running original installed cases");
		try
		{
			execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",staged],{
				cwd
				, env: {...process.env,TMPDIR: scratch,[key+"_TEST"]: "1",[key+"_REPORT"]: report}
				, stdio: ["ignore",log.fd,log.fd]
			});
		}
		catch(error)
		{
			console.error((await readFile(tap,"utf8")).slice(-7000));throw error;
		}
		finally
		{
			await log.close();
		}
		checkCorpusTap(await readFile(tap,"utf8"),title);const {reports}=JSON.parse(await readFile(report));
		assert.deepEqual(reports.map(r=>r.path),witRoutes);
		for(const [i,r] of reports.entries())
		{
			const old=ref.rows[i],root=join(dir,r.path),model=await readFile(join(root,"model.json"));
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"handoff/package-set-receipt.json")});
			const ir=JSON.parse(model).bindingIr,caller=sha256(await publicWitCaller(suite,ir));
			assert.deepEqual([r.profile,r.sourceRemovedBeforeInstallation,r.sourceTreeSha256,receipt.source.treeSha256,r.modelSha256,r.bindingIrSha256,caller],
				["wit-wasi",true,old.sourceTree,old.sourceTree,sha256(model),hashBindingIr(ir),old.facts.caller]);
			if(!repair)assert.deepEqual([r.modelSha256,r.bindingIrSha256],[old.model,old.binding]);
			assert.deepEqual(receipt.packages,r.packages);assert.equal(receipt.packages.length,1);const [pkg]=r.packages;
			assert.deepEqual([r.receiptSha256,pkg.target,pkg.artifacts.length,result.archives],[result.receiptSha256,"wit-wasi",1,1]);
			const observation=structuredClone(r.result??r.observation??{checks: r.checks});
			delete observation.libraries;delete observation.loadedLibraries;assert.equal(observation.checks,old.facts.checks);
			if(old.facts.result)assert.deepEqual(observation,old.facts.result);
			else assert.deepEqual([observation.calls,observation.rejections],[old.facts.calls,old.facts.rejected]);
			const row={
				route: r.path,archive: pkg.artifacts[0],receipt: r.receiptSha256
				, binding: r.bindingIrSha256,model: r.modelSha256,source: r.sourceTreeSha256
				, runtime: pkg.runtimeIdentity,caller
				, observation: sha256(canonicalJson(observation)),checks: observation.checks
			};
			if(pass==="first")rows.push(row);else assert.deepEqual(row,rows[i],"Independent builds or observations differed: "+r.path);
		}
		clean();
	}
	finally
	{
		await rm(scratch,{recursive: true,force: true});
	}
}
assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,2);
const verifier=execFileSync("git",["rev-parse","HEAD"],{cwd: fileURLToPath(new URL("..",import.meta.url)),encoding: "utf8"}).trim();
await writeFile(join(out,"comparison.json"),canonicalJson({product: witProduct,verifier,suite,test,rows}),{flag: "wx"});
