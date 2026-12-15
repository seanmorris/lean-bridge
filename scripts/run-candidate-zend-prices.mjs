/** @file Reproduce the original PHP-Wasm forwarding releases and run the portable field boundary client. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {applicationContract} from "./lib/candidate-application-callback.mjs";
import {exchangeBindingHash} from "./lib/candidate-exchange-placements.mjs";
import {checkCorpusTap,corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkZendPriceBuilds,zendPriceControl} from "./lib/repaired-zend-price-builds.mjs";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {exerciseInstalledIOBrowser} from "../tests/helpers/php-wasm-io-installed-browser.mjs";
import {checkZendPrices} from "./lib/candidate-zend-fields.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const candidate=repair?workshopPackageProduct:corpusCandidate;
const [checkout,stage,dest,kept,...rest]=args;assert.ok(checkout && !rest.length && (stage==="--preflight"?!dest&&!kept:["original","fields"].includes(stage)&&dest&&kept));
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const test="tests/helpers/php-wasm-tariff-installed.mjs",title="both installed PHP-Wasm packages round-trip callable fields and directly return a leased callable";
const fixtures="tests/fixtures/",nodeClient="php-wasm-sync-io-probe/installed-node.mjs",driver="structured-types/tariff-zend-host.mjs",php="structured-types/tariff-zend-application.php";
const sources={},program=new URL("./fixtures/candidate-zend-fields/fields.php",import.meta.url),programHash=sha256(await readFile(program));
for(const file of [test,...[nodeClient,driver,php,"structured-types/pass-application-quote.lean","onboarding/leased-closure-fields/Owned.lean"].map(s=>fixtures+s),...["staged-quote-project","php-wasm-graph-packages","php-wasm-io-installed-browser","owned-php-wasm-observer","brick-math","php-wasm-load-matrix"].map(s=>"tests/helpers/"+s+".mjs")])
{
	const bytes=await readFile(join(cwd,file));assert.deepEqual(bytes,git("show",candidate+":"+file));sources[file]=sha256(bytes);
}
const {prepareStagedQuoteProject,checkStagedQuoteIdentities}=await load("tests/helpers/staged-quote-project.mjs");
const {copyPackageSetHandoff}=await load("tests/helpers/package-set.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {readVerifiedPhpWasmCopiedPackageSet}=await load("src/release/php-wasm-copied-package.mjs");
const {bindPhpWasmReceiptArchives,installPhpWasmGraphPackages}=await load("tests/helpers/php-wasm-graph-packages.mjs");
const {buildOwnedPhpWasmObserver}=await load("tests/helpers/owned-php-wasm-observer.mjs");
const routes=["ordinary","reviewed"],env=process.env,hash=o=>sha256(canonicalJson(o)),json=async p=>JSON.parse(await readFile(p)),digest=async p=>sha256(await readFile(p));
const lean="a5b7145185c50be1f7984d06b262556e5ef1ec94d67b8c9bab9dbb301b074415",options={hostFunctions: true};
const reference=repair?await zendPriceControl():null;
if(repair)
{assert.deepEqual(sources,reference.groups.original.sources);assert.equal(programHash,reference.groups.fields.programHash);}
const scratch=await mkdtemp(join(tmpdir(),"zend-prices-")),authorConfigs={};
try
{
	for(const route of routes)
	{
		const project=join(scratch,route+"-source");await prepareStagedQuoteProject(project,route,"php-wasm",options);assert.equal(await digest(join(project,"Owned.lean")),lean);
		if(repair)
		{
			const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),row=reference.groups.original.records.first.rows[route];
			assert.equal((await inspectLeanProject(project)).sourceTreeSha256,row.tree);assert.equal(route==="reviewed"?await digest(join(project,"api.binding-ir.json")):null,row.identity.reviewedSourceSha256);
			authorConfigs[route]=await digest(join(project,"lean-bridge.exports.json"));
		}
		if(route==="reviewed")applicationContract(await json(join(project,"api.binding-ir.json")));await rm(project,{recursive: true});
	}
	if(stage==="--preflight") console.log("Verified both PHP-Wasm author routes and pinned public programs");
	else
	{
		const verifier=env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const keep=resolve(kept),out=resolve(dest);
		await mkdir(out,{recursive: true});const records={},captures=[];
		const tools={node: await digest(process.execPath),chromium: await digest(env.CHROMIUM_PATH),composer: await digest(env.LEAN_BRIDGE_COMPOSER),host: await digest(join(env.LEAN_BRIDGE_PHP_WASM_HOST,"package.json")),hostLock: await digest(join(env.LEAN_BRIDGE_PHP_WASM_HOST,"../../package-lock.json"))};
		const hashReport=async(name,row)=>{const bytes=canonicalJson(row);await writeFile(join(out,name),bytes,{flag: "wx"});return sha256(bytes);};
		if(stage==="original")
		{
			await mkdir(keep);
			for(const pass of ["first","second"])
			{
				const here=join(keep,pass),output=join(out,pass),instances=join(scratch,pass);await mkdir(here);await mkdir(output);await mkdir(instances);
				const e={...env,TMPDIR: instances,LEAN_BRIDGE_ZEND_TARIFF_APPLICATION: "1",LEAN_BRIDGE_ZEND_TARIFF_KEEP: here,LEAN_BRIDGE_ZEND_TARIFF_OUTPUT: output};
				const pre=[];if(repair)
				{e.LEAN_BRIDGE_PRICE_COMPILATIONS=join(output,"captures");await mkdir(e.LEAN_BRIDGE_PRICE_COMPILATIONS);pre.push("--import",fileURLToPath(new URL("./observe-zend-price-build.mjs",import.meta.url)));}
				const proc=spawnSync(process.execPath,[...pre,"--test","--test-concurrency=1",test],{cwd,env: e,encoding: "utf8",maxBuffer: 8<<20,timeout: 3000000});
				process.stdout.write(proc.stdout??"");process.stderr.write(proc.stderr??"");assert.ifError(proc.error);assert.equal(proc.signal,null);assert.equal(proc.status,0);checkCorpusTap(proc.stdout,title);
				await writeFile(join(output,"run.tap"),proc.stdout,{flag: "wx"});const roots=await readdir(here);assert.equal(roots.length,1);const rows={};
				for(const route of routes)
				{
					const obs=await json(join(output,route+".json")),release=join(here,roots[0],route),folder=join(release,"packages/php-wasm");
					const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")}),{report}=await readVerifiedPhpWasmCopiedPackageSet(folder);
					assert.equal(receipt.profiles.length,1);assert.equal(receipt.profiles[0].id,"php-wasm-copied-v1");
					assert.equal(obs.route,route);assert.equal(obs.receiptSha256,result.receiptSha256);assert.equal(obs.runtime,report.runtimeIdentity);assert.deepEqual(obs.archives,report.archives);
					const dir=join(folder,"component/package/compiled"),ir=await json(join(dir,"binding-ir.json")),model=await json(join(dir,"model.json"));
					const identity=checkStagedQuoteIdentities(model,ir,receipt.profiles[0],route,options);assert.equal(identity.bindingIrSha256,exchangeBindingHash(ir));assert.equal(obs.bindingIrSha256,identity.bindingIrSha256);assert.equal(obs.reviewedSourceSha256,identity.reviewedSourceSha256);
					checkZendPrices(obs.observations,false);assert.deepEqual(obs.sources,Object.fromEntries([nodeClient,driver,php].map(s=>[s,sources[fixtures+s]])));
					const original=join(output,route);await copyPackageSetHandoff(release,original);await bindPhpWasmReceiptArchives(original,report);
					rows[route]={tree: receipt.source.treeSha256,receipt: result.receiptSha256,model: await digest(join(dir,"model.json")),identity,contract: applicationContract(ir),archives: report.archives,installed: obs.installed,observer: obs.observer,runtime: obs.runtime,observations: obs.observations};
					console.log(pass+"/"+route+" installed Zend prices "+hash(rows[route]));
				}
				assert.notEqual(rows.ordinary.receipt,rows.reviewed.receipt);assert.notEqual(rows.ordinary.tree,rows.reviewed.tree);
				if(pass==="second")assert.deepEqual(rows,records.first.rows);
				records[pass]={rows,tap: sha256(proc.stdout)};clean();
				if(repair)
				{const builds=await Promise.all(routes.map(r=>json(join(e.LEAN_BRIDGE_PRICE_COMPILATIONS,r+".json"))));assert.deepEqual(builds.map(b=>b.config),routes.map(r=>authorConfigs[r]));captures.push({pass,builds});console.log(pass+" observed Zend price compiler calls "+hash(builds));}
			}
		}
		else
		{
			const first=join(keep,"first"),dirs=await readdir(first);assert.equal(dirs.length,1);const original=await json(join(out,"../original/comparison.json"));
			assert.deepEqual([original.stage,original.candidate,original.verifier,original.tools],["original",candidate,verifier,tools]);
			const observer=await buildOwnedPhpWasmObserver({directory: join(scratch,"observer"),runtimeRoot: join(env.LEAN_BRIDGE_PHP_INPUTS,"runtime"),phpSource: join(env.LEAN_BRIDGE_PHP_INPUTS,"php"),emsdkRoot: env.LEAN_BRIDGE_PHP_EMSDK});
			for(const route of routes)
			{
				const root=join(scratch,route+"-consumer"),folder=join(first,dirs[0],route,"packages/php-wasm"),p=original.records.first.rows[route],actual=await readVerifiedPhpWasmCopiedPackageSet(folder);await mkdir(root);
				const handoff=join(out,"../original/first",route),{result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
				assert.equal(result.receiptSha256,p.receipt);assert.deepEqual(p.archives,actual.report.archives);assert.deepEqual(p.observer,observer.identity);
				const archiveRoot=await bindPhpWasmReceiptArchives(handoff,actual.report),installed=await installPhpWasmGraphPackages({root,host: env.LEAN_BRIDGE_PHP_WASM_HOST,release: {...actual,output: folder,archiveRoot},diagnostic: console.log}),app=installed.deployment,component="@example/tariff-quotes";
				assert.deepEqual(p.installed,{host: installed.host.archiveSha256,component: hash(installed.installed["node_modules/"+component]),composer: hash(installed.installed["vendor/example/tariff-quotes"])});
				for(const [src,name] of [[program,"consumer.php"],[join(cwd,fixtures,nodeClient),"installed-node.mjs"],[join(cwd,fixtures,driver),"installed.mjs"]]) await copyFile(src,join(app,name));
				await writeFile(join(app,"observer.so"),observer.bytes);const observations=[];
				for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])
				{
					const text=runCleanStockApplication(process.execPath,["installed-node.mjs",mode,loading],{cwd: app,env: {PATH: "/no-author-tools",LANG: "C.UTF-8",TMPDIR: scratch},timeout: 120000,maxBuffer: 4<<20});
					observations.push({host: "Node",mode,loading,result: JSON.parse(text)});
				}
				const browser=await exerciseInstalledIOBrowser({app,host: join(app,"node_modules/php-wasm"),component,observer: true,t: {diagnostic: console.log},checkResult: text=>assert.ok(Array.isArray(JSON.parse(text).rows))});
				for(const obs of browser) observations.push({...obs,result: JSON.parse(obs.result)});checkZendPrices(observations,true);
				const dependencies={npm: Object.fromEntries(Object.entries(installed.npmLock.packages).filter(([k])=>k).map(([k,v])=>[k,{version: v.version,integrity: v.integrity}])),composer: installed.composerEvidence.lock.packages.map(p=>({name: p.name,version: p.version,shasum: p.dist.shasum??null}))};
				records[route]={receipt: p.receipt,installed: p.installed,archives: p.archives,observer: observer.identity,dependencies,observations};console.log(route+" installed Zend fields "+hash(records[route]));await rm(root,{recursive: true});
			}
		}
		if(repair&&stage==="original")checkZendPriceBuilds(captures,records,reference);
		clean();console.log(stage+" verified Zend comparison "+await hashReport("comparison.json",{schemaVersion: 1,stage,candidate,verifier,tools,sources,programHash,records,...repair&&stage==="original"?{captures}:{}}));
	}
}
finally
{await rm(scratch,{recursive: true});}
