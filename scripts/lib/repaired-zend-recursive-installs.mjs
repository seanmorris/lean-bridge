/** @file Independently resolve and exercise the original recursive PHP applications from the three delivered archives. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {lstat,mkdir,mkdtemp,readFile,rename,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkZendRecursiveCalls} from "./candidate-zend-recursive-build.mjs";
import {installVerifiedNpmByName} from "./candidate-zend-npm-install.mjs";
import {installZendComposerByName} from "./candidate-zend-worker-deploy.mjs";
import {copiedPhpPackages} from "./successor-php-wasm-install.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Install the recursive PHP-Wasm client and compare original and moved deployments.
 *
 * @param dir - Directory containing the verified package handoff.
 * @param row - Recorded evidence for one author route.
 * @param engine - PHP-Wasm interpreter package used by the application.
 * @param load - Load a helper from the immutable product checkout.
 * @param consumer - Original recursive PHP client.
 * @param documentation - Original documentation client for the recursive package.
 * @param extension - Extension selection for the PHP-Wasm request.
 */
export async function installRecursiveZendClient(dir,row,engine,load,consumer,documentation,extension)
{
	const appName="@lean-bridge-test/recursive-callables",apiName="lean-bridge-test/recursive-callables";
	assert.deepEqual([row.packages.component.name,row.packages.api.name],[appName,apiName]);
	const read=async p=>{
		const {name,version,archive}=p;assert.match(archive.path,/^packages\/php-wasm\/archives\/[\w@.+-]+\.(?:tgz|zip)$/u);
		const bytes=await readFile(join(dir,"handoff",archive.path));assert.equal(bytes.length,archive.bytes);assert.equal(sha256(bytes),archive.sha256);
		return {name,version,bytes,sha256: archive.sha256};
	};
	const [main,runtime,api]=await Promise.all(["component","runtime","api"].map(k=>read(row.packages[k])));
	const npmPackages=copiedPhpPackages(appName,[main,runtime]);
	const {brickMathRepository,composerFileUrl}=await load("tests/helpers/brick-math.mjs");
	const {bundlePhpWasmGraph}=await load("tests/helpers/php-wasm-graph-browser.mjs"),{checkPhpWasmRecursiveHosts}=await load("tests/helpers/php-wasm-recursive-callable-hosts.mjs");
	const scratch=await mkdtemp(join(tmpdir(),"lb-stock-recursive-zend-")),app=join(scratch,"app"),moved=join(scratch,"moved"),feed=join(scratch,"feed"),home=join(scratch,"home");
	try
	{
		await mkdir(app);const npm=await installVerifiedNpmByName(app,[...npmPackages,engine],{[appName]: main.version});
		const composer=await installZendComposerByName({app,feed,home,archives: [api],brickMathRepository,composerFileUrl});
		await rm(feed,{recursive: true});await rm(home,{recursive: true});await bundlePhpWasmGraph(app,appName);
		const stages={};
		for(const [stage,path] of [["installed",app],["relocated",moved]])
		{
			if(stage==="relocated")
			{await rename(app,moved);await assert.rejects(lstat(app),{code: "ENOENT"});}
			const {executions,browser,sources}=await checkPhpWasmRecursiveHosts({deployment: path,name: appName,request: {path: row.path==="reviewed-ir"?"reviewed":"ordinary",mixed: false,extension},consumer,documentation,diagnostic: ()=>{}});
			assert.deepEqual(sources,row.sources);
			// Compare every requested asset with the deployed file bytes, not just its presence in the package.
			const assets={};for(const r of browser.executions)for(const {path: f} of r.requests)if(!Object.hasOwn(assets,f))
			{
				assert.ok(f&&!f.startsWith("/")&&!f.split("/").some(p=>!p||p==="."||p===".."));const b=await readFile(join(path,f));assets[f]={bytes: b.length,sha256: sha256(b)};
			}
			const all=[...executions,...browser.executions],calls=checkZendRecursiveCalls(all,row.libs,assets);assert.deepEqual(calls,row.calls);
			for(const item of all)assert.deepEqual(item.observed,row.program);
			const requests=browser.executions.map(r=>hash(r.requests));assert.deepEqual(requests,row.browserRequests);
			stages[stage]={calls,requests,sources,browser: {version: browser.version,executable: browser.executableSha256},result: hash(all.map(r=>withoutEvidenceFields(r,"requests")))};
		}
		assert.deepEqual(stages.installed,stages.relocated);return {npm,composer,stages};
	}finally
	{await rm(scratch,{recursive: true});}
}
