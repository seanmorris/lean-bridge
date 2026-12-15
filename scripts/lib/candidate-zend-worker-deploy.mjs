/** @file Install the frozen Zend worker pair by name, then exercise the same installation on either side of a move. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createHash} from "node:crypto";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,symlink,unlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {promisify} from "node:util";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {installZendApplicationNpm,installZendNpmByName} from "./candidate-zend-npm-install.mjs";

const run=promisify(execFile),names=["@example/php-workshop","@example/php-sidekick"];
const digest=(bytes,alg="sha256")=>createHash(alg).update(bytes).digest("hex");
const stdout="PHP Zend API: installed class bindings, typed errors, scoped cancellation and cursors passed; zero live owners";
export const zendWorkerOutputs={embedded: "embedded: "+stdout,composer: "composer: "+stdout,chromium: "Chromium: "+stdout,trap: "callback trap preserved; peer refused; new work refused"};
const depend=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version});

/**
 * Resolve both release receipts, insisting on one byte-identical runtime and two independent components.
 *
 * @param primary - Primary worker release.
 * @param peer - Peer worker release.
 * @param profile - Runtime profile requested by both components.
 */
export async function zendWorkerDeployInputs(primary,peer,profile="php-wasm-threaded-task-v1")
{
	assert.ok(["php-wasm-threaded-task-v1","php-wasm-zend-host-io-v1"].includes(profile));
	const npm=new Map(),composer=[];
	for(const [n,dir] of [primary,peer].entries())
	{
		const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
		const roles=Object.fromEntries(receipt.packages.map(p=>[p.role,p]));
		assert.deepEqual(Object.keys(roles).sort(),["api","component","runtime"]);assert.equal(receipt.packages.length,3);
		const {api,component,runtime}=roles;
		assert.deepEqual(receipt.profiles.map(p=>p.id),[profile]);
		for(const p of receipt.packages) assert.deepEqual([p.target,p.profile,p.artifacts.length],["php-wasm",profile,1]);
		assert.deepEqual([component.name,api.name,api.version,runtime.name],[names[n],names[n].slice(1),"1.0.0","@lean-bridge/runtime"]);
		assert.deepEqual(component.requires,[depend(runtime)]);
		assert.deepEqual(api.requires.map(d=>d.name).sort(),[component.name,runtime.name].sort());
		for(const p of [component,runtime,api])
		{
			const [a]=p.artifacts,bytes=await readFile(join(dir,a.path));
			assert.deepEqual([digest(bytes),bytes.length],[a.sha256,a.bytes]);
			const row={name: p.name,version: p.version,bytes,sha256: a.sha256};
			if(p===api) composer.push(row);else if(npm.has(p.name)) assert.equal(npm.get(p.name).sha256,row.sha256);
			else npm.set(p.name,row);
		}
	}
	return {npm: [...npm.values()],composer};
}

/**
 * Install the genuine npm and Composer releases and verify the files the two PHP loading modes use.
 *
 * @param options - Isolated deployment settings.
 * @param options.app - Directory of the consuming application.
 * @param options.feed - Temporary directory for the local package feed.
 * @param options.home - Isolated Composer home.
 * @param options.primary - Primary worker release.
 * @param options.peer - Peer worker release.
 * @param options.brickMathRepository - Local dependency repository for Brick Math.
 * @param options.composerFileUrl - Convert a local archive path to a Composer URL.
 * @param options.profile - Runtime profile requested by both components.
 * @param options.engine - Pinned PHP-Wasm engine when required.
 */
export async function installZendWorkerPair({app,feed,home,primary,peer,brickMathRepository,composerFileUrl,profile="php-wasm-threaded-task-v1",engine=null})
{
	const inputs=await zendWorkerDeployInputs(primary,peer,profile);
	if(engine)assert.equal(profile,"php-wasm-threaded-task-v1");
	const npm=engine?await installZendApplicationNpm(app,inputs.npm,engine):await installZendNpmByName(app,inputs.npm,profile);
	const composer=await installZendComposerByName({app,feed,home,archives: inputs.composer,brickMathRepository,composerFileUrl});
	for(const p of inputs.composer) for(const [path,data] of readClosedPackageZip(p.bytes))
		if(path.startsWith("src/")) assert.ok(data.equals(await readFile(join(app,"node_modules","@"+p.name,"php",path))),path);
	return {npm,composer};
}

/**
 * Resolve only the requested Composer package names and check installed files against their original ZIPs.
 *
 * @param options - Isolated deployment settings.
 * @param options.app - Directory of the consuming application.
 * @param options.feed - Temporary directory for the local package feed.
 * @param options.home - Isolated Composer home.
 * @param options.archives - Original Composer release archives.
 * @param options.brickMathRepository - Local dependency repository for Brick Math.
 * @param options.composerFileUrl - Convert a local archive path to a Composer URL.
 */
export async function installZendComposerByName({app,feed,home,archives,brickMathRepository,composerFileUrl})
{
	await mkdir(feed);await mkdir(home);
	const packages=[],filesByName=new Map();
	for(const p of archives)
	{
		assert.equal(digest(p.bytes),p.sha256);
		const files=readClosedPackageZip(p.bytes),m=JSON.parse(files.get("composer.json"));
		assert.deepEqual([m.name,m.version,m.require],[p.name,p.version,{"brick/math": "1.0.0",php: ">=8.4 <8.5"}]);
		const path=join(feed,p.sha256+".zip");await writeFile(path,p.bytes,{flag: "wx"});
		m.dist={type: "zip",url: composerFileUrl(path),shasum: digest(p.bytes,"sha1")};
		packages.push(m);filesByName.set(p.name,files);
	}
	const brick=(await brickMathRepository(feed)).package;packages.push(brick);
	const direct=Object.fromEntries(archives.map(p=>[p.name,p.version]));
	const manifest={name: "local/zend-consumer",config: {platform: {php: "8.4.1"}},require: direct,repositories: [...packages.map(p=>({type: "package",package: p})),{packagist: false}]};
	await writeFile(join(app,"composer.json"),JSON.stringify(manifest),{flag: "wx"});
	await run("composer",["--no-plugins","--no-scripts","--no-interaction","--no-cache","install","--prefer-dist"],
		{cwd: app,env: {PATH: process.env.PATH,HOME: home,COMPOSER_ALLOW_SUPERUSER: "1",COMPOSER_DISABLE_NETWORK: "1",COMPOSER_HOME: home},timeout: 60000});
	const lock=JSON.parse(await readFile(join(app,"composer.lock")));
	assert.deepEqual(lock.packages.map(p=>p.name).sort(),packages.map(p=>p.name).sort());
	const composer={};
	for(const p of packages)
	{
		const dep=lock.packages.find(x=>x.name===p.name);
		assert.deepEqual([dep.version,dep.dist],[p.version,p.dist]);
		composer[p.name]={version: p.version,shasum: p.dist.shasum};
		for(const [path,data] of filesByName.get(p.name)??[])
		{
			assert.ok(data.equals(await readFile(join(app,"vendor",p.name,path))),path);
		}
	}
	return {direct,packages: composer};
}

/**
 * Execute original public clients on one installed app. No producer tree or feed is available to the callers.
 *
 * @param options - Worker applications and runtime selection.
 * @param options.primary - Primary worker release.
 * @param options.peer - Peer worker release.
 * @param options.load - Import a helper from the candidate checkout.
 * @param options.candidate - Root of the candidate checkout.
 * @param options.host - Selected downstream host.
 * @param options.engine - Pinned PHP-Wasm engine when required.
 */
export async function exerciseZendWorkerPair({primary,peer,load,candidate,host,engine=null})
{
	const root=await mkdtemp(join(tmpdir(),"zend-named-consumer-")),app=join(root,"app"),moved=join(root,"moved");
	const feed=join(root,"feed"),home=join(root,"composer-home"),fixture=join(candidate,"tests/fixtures/php-wasm-task-owner");
	try
	{
		await mkdir(app);
		const {brickMathRepository,composerFileUrl}=await load("tests/helpers/brick-math.mjs");
		const installed=await installZendWorkerPair({app,feed,home,primary,peer,brickMathRepository,composerFileUrl,engine});
		if(engine)assert.ok((await lstat(join(app,"node_modules/php-wasm"))).isDirectory());
		else await symlink(await realpath(host),join(app,"node_modules/php-wasm"),"dir");
		await rm(feed,{recursive: true});await rm(home,{recursive: true});
		for(const [src,dst] of [["installed.mjs","installed.mjs"],["installed-realms.mjs","installed-realms.mjs"],["zend-trap.php","trap.php"],["trap.mjs","trap.mjs"]])
			await copyFile(join(fixture,src),join(app,dst));
		const extra=await readFile(join(fixture,"zend-functions.php"),"utf8");assert.ok(extra.startsWith("<?php\n"));
		await writeFile(join(app,"installed.php"),(await readFile(join(fixture,"zend-installed.php"),"utf8"))+"\n"+extra.slice(6));
		const {exercisePhpTaskBrowser}=await load("tests/helpers/php-wasm-task-browser.mjs");
		const runs={};
		for(const [phase,cwd] of [["installed",app],["relocated",moved]])
		{
			if(phase==="relocated")
			{await rename(app,moved);await assert.rejects(lstat(app),{code: "ENOENT"});}
			const executions={};
			for(const [mode,args] of [["embedded",["installed.mjs","embedded"]],["composer",["installed.mjs","composer"]],["trap",["trap.mjs"]]])
			{
				const result=await run(process.execPath,[...args,...names],{cwd,env: {PATH: "/no-producer-tools",CHECK_RETURNED_FUNCTIONS: "1"},timeout: 90000});
				assert.equal(result.stderr,"");executions[mode]=result.stdout.trim();
			}
			executions.chromium=await exercisePhpTaskBrowser({root,consumer: cwd,name: names[0],other: names[1],zend: true});
			assert.deepEqual(executions,zendWorkerOutputs);runs[phase]=executions;
			// The original browser helper creates this file exclusively for each invocation.
			await unlink(join(cwd,"index.html"));
		}
		return {installed,runs};
	}finally
	{await rm(root,{recursive: true,force: true});}
}
