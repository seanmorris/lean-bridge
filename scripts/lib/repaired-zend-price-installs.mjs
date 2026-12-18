/** @file Exercise the exact installed price packages in both real VMs, then move and repeat. */
import assert from "node:assert/strict";
import {lstat,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkZendPrices} from "./candidate-zend-fields.mjs";
import {installVerifiedNpmByName} from "./candidate-zend-npm-install.mjs";
import {installZendComposerByName} from "./candidate-zend-worker-deploy.mjs";
import {copiedPhpPackages} from "./successor-php-wasm-install.mjs";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {exerciseInstalledIOBrowser} from "../../tests/helpers/php-wasm-io-installed-browser.mjs";
const component="@example/tariff-quotes",api="example/tariff-quotes",runtime="@lean-bridge/php-wasm-copied-runtime";
const files={"installed.mjs": "structured-types/tariff-zend-host.mjs","installed-node.mjs": "php-wasm-sync-io-probe/installed-node.mjs","application": "structured-types/tariff-zend-application.php"};

/**
 * Reinstall the price application and its boundary client with the guarded verifier.
 *
 * @param options - Authenticated handoff, source readers, package records and observer toolchain.
 */
export async function installZendPrices(options)
{
	const {handoff,row,fields,sources,boundary,boundaryHash,engine,load,blob,phpSource,emsdkRoot}=options;
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	const {result,receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.deepEqual([result.receiptSha256,result.archives,receipt.source.treeSha256],[row.receipt,3,row.tree]);
	assert.deepEqual(receipt.profiles,[{id: "php-wasm-copied-v1",runtimeIdentity: row.runtime,bindingIrSha256: row.identity.bindingIrSha256}]);
	const packs={};
	for(const p of receipt.packages)
	{
		assert.equal(p.artifacts.length,1);const a=p.artifacts[0],expected=row.archives.find(e=>e.role===p.role);
		assert.deepEqual([p.name,p.version,p.ecosystem,a.bytes,a.sha256,a.path],[expected.name,expected.version,expected.ecosystem,expected.bytes,expected.sha256,"packages/php-wasm/archives/"+expected.archive]);
		const bytes=await readFile(join(handoff,a.path));assert.equal(sha256(bytes),a.sha256);packs[p.role]={name: p.name,version: p.version,bytes,sha256: a.sha256};
	}
	assert.deepEqual([packs.component.name,packs.api.name,packs.runtime.name],[component,api,runtime]);
	assert.equal(sha256(boundary),boundaryHash);
	const {buildOwnedPhpWasmObserver}=await load("tests/helpers/owned-php-wasm-observer.mjs");
	const {brickMathRepository,composerFileUrl}=await load("tests/helpers/brick-math.mjs");
	const root=await mkdtemp(join(tmpdir(),"lb-stock-prices-")),app=join(root,"app"),moved=join(root,"moved"),feed=join(root,"feed"),home=join(root,"home");
	try
	{
		await mkdir(app);const npm=await installVerifiedNpmByName(app,[...copiedPhpPackages(component,[packs.component,packs.runtime]),engine],{[component]: packs.component.version});
		const composer=await installZendComposerByName({app,feed,home,archives: [packs.api],brickMathRepository,composerFileUrl});
		await rm(feed,{recursive: true});await rm(home,{recursive: true});
		const diagnosticRoot=join(root,"diagnostic"),observer=await buildOwnedPhpWasmObserver({directory: diagnosticRoot,runtimeRoot: join(app,"node_modules",runtime,"compiled"),phpSource,emsdkRoot});
		assert.deepEqual(observer.identity,row.observer);assert.equal(sha256(observer.bytes),row.observer.binarySha256);
		await writeFile(join(app,"observer.so"),observer.bytes,{flag: "wx"});await rm(diagnosticRoot,{recursive: true});
		const clients={};for(const [dest,src] of Object.entries(files))
		{
			const p="tests/fixtures/"+src;clients[dest]=blob(p);assert.equal(sha256(clients[dest]),sources[p]);if(dest!=="application")await writeFile(join(app,dest),clients[dest],{flag: "wx"});
		}
		const stages={};for(const [stage,dir] of [["installed",app],["relocated",moved]])
		{
			if(stage==="relocated")
			{
				await rename(app,moved);
				await assert.rejects(lstat(app),{code: "ENOENT"});
			}
			const sets={};for(const [name,program,reference] of [["application",clients.application,row.observations],["fields",boundary,fields.observations]])
			{
				await writeFile(join(dir,"consumer.php"),program);const obs=[];
				for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])
				{
					const env={LANG: "C.UTF-8",PATH: "/no-author-tools",TMPDIR: root};
					const out=runCleanStockApplication(process.execPath,["installed-node.mjs",mode,loading],{cwd: dir,env,timeout: 120000,maxBuffer: 4<<20});
					obs.push({host: "Node",mode,loading,result: JSON.parse(out)});
				}
				const t={diagnostic: ()=>{}};
				const browser=await exerciseInstalledIOBrowser({app: dir,host: join(dir,"node_modules/php-wasm"),component,observer: true,t,checkResult: text=>JSON.parse(text)});
				obs.push(...browser.map(b=>({...b,result: JSON.parse(b.result)})));
				checkZendPrices(obs,name==="fields");assert.deepEqual(obs,reference);
				sets[name]={program: sha256(program),observations: obs};console.log(stage+" "+name+" passed all eight installed PHP VMs on "+row.tree.slice(0,12));
			}
			stages[stage]=sets;
		}
		assert.deepEqual(stages.installed,stages.relocated);
		const hashes=Object.fromEntries(Object.entries(clients).map(([n,b])=>[n,sha256(b)]));
		const relocated=sha256(canonicalJson(stages.relocated));
		return {
			receipt: result.receiptSha256,tree: row.tree,npm,composer
			, observer: observer.identity,clients: hashes
			, node: sha256(await readFile(process.execPath))
			, chromium: sha256(await readFile(process.env.CHROMIUM_PATH))
			, stages: {installed: stages.installed,relocated}
		};
	}
	finally
	{await rm(root,{recursive: true});}
}
