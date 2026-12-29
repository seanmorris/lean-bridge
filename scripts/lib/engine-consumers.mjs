/** @file Exercise applications outside the producer checkout with only the delivered archives. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,cp,mkdir,readFile,symlink,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {promisify} from "node:util";
import {pathToFileURL} from "node:url";
import {runNativeShopClients} from "../../tests/helpers/native-shop-clients.mjs";
import {browserEngines,profileSet} from "./engine-acceptance.mjs";

const execute=promisify(execFile);
const fixture={owned: "onboarding/owned-dotnet-callables",imports: "javascript-host-meter",tasks: "javascript-wasm-retained-tasks",streams: "javascript-wasm-generated-tasks"};
/**
 * Commit the same licensed source tree for both isolated transports.
 *
 * @param cwd - New scratch project directory.
 * @param scenario - Qualification case.
 * @param targets - Package targets.
 */
export const prepareEngineProject=async (cwd,scenario,targets)=>{
	const path=join(cwd,"lean-bridge.exports.json");
	let config;
	if(Object.hasOwn(fixture,scenario))
	{
		await cp(join("tests/fixtures",fixture[scenario]),cwd,{recursive: true});
		config=JSON.parse(await readFile(path,"utf8"));
	}
	else
	{
		await mkdir(cwd);
		await writeFile(join(cwd,"lakefile.toml"),'name = "shop"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Shop"\n');
		await writeFile(join(cwd,"Shop.lean"),"namespace Shop\ndef quote (value : UInt32) : UInt32 := value * 2 + 6\nend Shop\n");
		await copyFile("lean-toolchain",join(cwd,"lean-toolchain"));
		const coordinates={
			npm: {name: "@example/shop",version: "2.0.0"}
			, cpan: {module: "LeanBridge::Shop",version: "1.000"}
			, "php-wasm": {npm: {name: "@example/shop-php-wasm",version: "2.0.0"},composer: {name: "example/shop-wasm",version: "2.0.0"}}
		};
		config={schemaVersion: 1,modules: ["Shop"],exports: ["Shop.quote"],targets: Object.fromEntries(targets.filter(key=>coordinates[key]).map(key=>[key,coordinates[key]]))};
		if(!Object.keys(config.targets).length)delete config.targets;
	}
	config.package={...config.package,license: "MIT"};
	await writeFile(path,JSON.stringify(config)+"\n");
	await copyFile("LICENSE",join(cwd,"LICENSE"));
	const git=async (...args)=>(await execute("git",args,{cwd})).stdout.trim();
	await git("init","-q");
	await git("add",".");
	await git("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-qm","Engine check");
	return git("rev-parse","HEAD");
};

const browserConsumers=async root=>{
	const {build,preview}=await import("vite");
	const browsers=await import("playwright");
	for(const name of ["react","react-dom","scheduler"])
		await symlink(resolve("node_modules",name),join(root,"node_modules",name),"dir");
	await writeFile(join(root,"index.html"),'<div id="react"></div><script type="module" src="/main.js"></script>');
	await writeFile(join(root,"worker.js"),'import {quote} from "@example/shop"; postMessage(quote(20));');
	await writeFile(join(root,"main.js"),`import {quote} from "@example/shop";
import {createRoot} from "react-dom/client";
import {createElement} from "react";
globalThis.document.body.dataset.answer=String(quote(20));
createRoot(globalThis.document.querySelector("#react")).render(createElement("span",{},String(quote(20))));
const worker=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});
worker.onmessage=({data})=>{globalThis.document.body.dataset.worker=String(data);worker.terminate()};`);
	const config={root,configFile: false,logLevel: "warn",build: {target: "esnext"},worker: {format: "es"}};
	await build(config);
	const server=await preview({...config,preview: {host: "127.0.0.1",port: 0,headers: {"Cross-Origin-Opener-Policy": "same-origin","Cross-Origin-Embedder-Policy": "require-corp"}}});
	const passed=[];
	try
	{
		for(const name of browserEngines)
		{
			const browser=await browsers[name].launch();
			try
			{
				const page=await browser.newPage();
				page.on("pageerror",error=>console.error(error.message));
				await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
				await page.waitForFunction(()=>globalThis.document.body.dataset.answer==="46"&&globalThis.document.body.dataset.worker==="46"&&globalThis.document.querySelector("#react").textContent==="46");
				passed.push(name);
			}
			finally
			{await browser.close();}
		}
	}
	finally
	{await server.close();}
	return passed;
};

/**
 * Install the selected targets, then run applications with known results.
 *
 * @param options - Verified release files and an empty working directory.
 * @param options.root - Release directory.
 * @param options.packages - Verified archive paths.
 * @param options.targets - Selected ecosystems.
 * @param options.scenario - Test case.
 * @param options.consumer - Scratch location.
 */
export const runConsumers=async ({root,packages,targets,scenario,consumer})=>{
	await mkdir(consumer);
	const nativeTargets=targets.filter(t=>!["npm","php-wasm"].includes(t));
	const profiles=[];
	let browsers=[];
	if(nativeTargets.length)
	{
		await runNativeShopClients({release: {output: root,packages},nativeTargets,context: {directory: consumer,names: {root: "Shop",operation: "quote"}},consumer,expected: "46",environment: process.env,perl: "/usr/bin/perl",xsMode: "auto",kotlin: true,nativeRoot: scenario==="mixed"?"profiles/native":"."});
		profiles.push(...profileSet(nativeTargets));
	}
	const run=(cmd,args)=>execute(cmd,args,{cwd: consumer,timeout: 120000});
	const save=(file,source)=>writeFile(join(consumer,file),source);
	const tgz=packages.flatMap(pkg=>pkg.archives).filter(file=>file.path.endsWith(".tgz")).map(file=>join(root,file.path));
	if(targets.includes("npm")||targets.includes("php-wasm"))
	{
		assert.ok(tgz.length);
		await save("package.json",'{"private":true,"type":"module"}\n');
		await run("npm",["install","--offline","--ignore-scripts","--no-audit","--no-fund","--legacy-peer-deps",...tgz]);
	}
	if(targets.includes("npm"))
	{
		const name=JSON.stringify(packages.find(pkg=>pkg.target==="npm").name);
		if(scenario==="streams")
			await copyFile("tests/fixtures/javascript-wasm-task-runtime/public-consumer.mjs",join(consumer,"exercise.mjs"));
		const source={
			owned: `import api from ${name};const t=api.newTicket(1n<<120n,"nix");assert.equal(api.serial(t),1n<<120n);t.dispose();api.close();`
			, imports: `import {withHosts} from ${name};class Box{constructor(n){this.level=n} read(){return this.level} identity(){return this}} const api=withHosts({Box});assert.equal(await api.read(await api.make(46)),46);`
			, streams: 'import {exercise} from "./exercise.mjs";assert.equal((await exercise()).checks,47);'
			, tasks: `import * as api from ${name};import {closeTaskRuntime} from "@lean-bridge/runtime";try{assert.equal(await api.factory(41,api.add),42);}finally{await closeTaskRuntime();}`
		}[scenario]??'import {quote} from "@example/shop";assert.equal(quote(20),46);';
		await save("call.mjs",`import assert from "node:assert/strict";${source}`);
		await run(process.execPath,["call.mjs"]);
		profiles.push("node-javascript");
		if(scenario==="copied")
		{
			await save("typed.mts",'import {quote} from "@example/shop"; const n:number=quote(20); if(n!==46) throw Error(String(n));');
			await run(resolve("node_modules/.bin/tsc"),["--strict","--module","nodenext","--target","es2022","--typeRoots","./node_modules/@types","typed.mts"]);
			await run(process.execPath,["typed.mjs"]);
			browsers=await browserConsumers(consumer);
			profiles.push("node-typescript","browser-javascript","browser-react","browser-worker");
		}
	}
	if(targets.includes("php-wasm"))
	{
		const host=pathToFileURL(resolve("build/php-wasm-host/node_modules/php-wasm/PhpNode.mjs")).href;
		await save("zend.mjs",`import {PhpNode} from ${JSON.stringify(host)};
import api from "@example/shop-php-wasm";
import assert from "node:assert/strict";
const php=new PhpNode({version:"8.4",sharedLibs:[api]});
let output="", errors="";
for(const type of ["output","error"])php.addEventListener(type,e=>{for(const part of e.detail)if(type==="output")output+=part;else errors+=part;});
assert.equal(await php.run("<?php require '"+api.autoload+"'; echo LeanShop\\\\quote(Brick\\\\Math\\\\BigInteger::of('20'));"),0);
assert.equal(errors,"");assert.equal(output,"46");`);
		await run(process.execPath,["zend.mjs"]);
		profiles.push("php-wasm");
	}
	return {profiles: profiles.sort(),browsers};
};
