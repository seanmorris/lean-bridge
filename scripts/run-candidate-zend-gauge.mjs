/** @file Exercise the same installed record across independent PHP components in two PHP-Wasm hosts. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {installZendWorkerPair} from "./lib/candidate-zend-worker-deploy.mjs";

const [checkout,release,peerRelease,author,phpHost,destination,...extra]=process.argv.slice(2);
assert.ok(checkout && release && peerRelease && ["ordinary","reviewed"].includes(author) && phpHost && destination && !extra.length);
const candidate=await realpath(checkout),load=p=>import(pathToFileURL(join(candidate,p))),run=promisify(execFile);
assert.equal((await run("git",["rev-parse","HEAD"],{cwd: candidate})).stdout.trim(),corpusCandidate);
assert.equal((await run("git",["status","--porcelain","--untracked-files=no"],{cwd: candidate})).stdout,"");
const primary=await realpath(release),peer=await realpath(peerRelease),host=await realpath(phpHost);
assert.deepEqual((( {name,version} )=>[name,version])(JSON.parse(await readFile(join(host,"package.json")))),["php-wasm","0.1.0"]);
const fixture=n=>new URL("../tests/fixtures/candidate-zend-gauge/"+n,import.meta.url),profile="php-wasm-zend-host-io-v1";
const {brickMathRepository,composerFileUrl}=await load("tests/helpers/brick-math.mjs");
const {runInstalledChromium}=await load("tests/helpers/javascript-wasm-installed-browser.mjs");
const receipts={},archives={};
for(const [role,dir] of [["primary",primary],["peer",peer]])
{
	const {result,receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	receipts[role]=result.receiptSha256;
	archives[role]=Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0].sha256]));
	assert.deepEqual(receipt.profiles.map(p=>p.id),[profile]);
	const component=receipt.packages.find(p=>p.role==="component");
	const files=readClosedPackageTarGz(await readFile(join(dir,component.artifacts[0].path)),{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
	const ir=JSON.parse(files.get("metadata/binding-ir.json")),review=files.get("metadata/review.binding-ir.json");
	assert.equal(Boolean(review),role==="primary" && author==="reviewed");
	if(review)
	{
		assert.equal(sha256(review),"e7771be351d4f09f81484714736e95e2c8c1f62b0dd41afb8f6c5e69b1bb82bb");
		assert.deepEqual(JSON.parse(review),ir);
	}
	const record=ir.types.find(t=>t.id==="lean:Gauge.Pair");
	if(role==="peer")
	{assert.equal(record,undefined);continue;}
	assert.deepEqual(record.fields.map(f=>[f.name,f.type]),[
		["lead",{kind: "named",id: "host:meter.Box"}]
		, ["sample",{kind: "primitive",name: "bytes"}]
		, ["sequence",{kind: "primitive",name: "nat"}]
		, ["spare",{kind: "named",id: "host:meter.Box"}]
	]);
	assert.deepEqual(ir.types.find(t=>t.id==="host:meter.Box").host,{dynamic: false,identity: "weak-canonical",targets: ["php"]});
}
const root=await mkdtemp(join(tmpdir(),"gauge-install-")),app=join(root,"blank"),moved=join(root,"relocated"),feed=join(root,"feed"),home=join(root,"composer-home");
try
{
	await mkdir(app);
	const install=await installZendWorkerPair({app,feed,home,primary,peer,brickMathRepository,composerFileUrl,profile});
	await symlink(host,join(app,"node_modules/php-wasm"),"dir");
	for(const [src,name] of [["consumer.php","gauge.php"],["node.mjs","node.mjs"],["installed.mjs","installed.mjs"]]) await copyFile(fixture(src),join(app,name));
	await rm(feed,{recursive: true});await rm(home,{recursive: true});await rename(app,moved);
	for(const p of [feed,home,app])await assert.rejects(lstat(p),{code: "ENOENT"});
	const names=["@example/php-workshop","@example/php-sidekick","@lean-bridge/runtime"];
	const imports=Object.fromEntries(names.map(n=>[n,"/node_modules/"+n+"/index.mjs"]));
	await writeFile(join(moved,"index.html"),'<!doctype html><link rel="icon" href="data:,"><script type="importmap">'+JSON.stringify({imports})+'</script>');
	const vendors=[];
	/**
	 * Inventory only regular files in the installed Composer vendor tree.
	 *
	 * @param rel - Application-relative vendor directory.
	 */
	async function walk(rel)
	{
		for(const e of await readdir(join(moved,rel),{withFileTypes: true}))
		{
			const file=rel+"/"+e.name;if(e.isDirectory())await walk(file);else
			{assert.ok(e.isFile());vendors.push(file);}
		}
	}
	await walk("vendor");vendors.sort();await writeFile(join(moved,"vendor-files.json"),JSON.stringify(vendors));
	const program=await readFile(fixture("consumer.php"),"utf8"),runs=[];
	const expected={code: 0,stdout: "Gauge: alias, invalid field, recovery, swapped identities, sibling values and peer mutation passed",stderr: ""};
	for(const mode of ["embedded","composer"])
	{
		const node=await run(process.execPath,["node.mjs",mode],{cwd: moved,env: {PATH: "/no-producer-tools"},timeout: 90000});
		assert.equal(node.stderr,"");assert.deepEqual(JSON.parse(node.stdout),expected);
		runs.push({host: "Node",mode,...expected});
		const result=await runInstalledChromium({
			root
			, consumer: moved
			, names
			, assembledDirectory: moved
			, isolated: false
			, timeoutMs: 90000
			, argument: {mode,program,files: vendors}
			, evaluate: async({mode,program,files})=>{
				if(globalThis.crossOriginIsolated) throw new Error("Unexpected isolated page");
				const {PhpWeb}=await import("/node_modules/php-wasm/PhpWeb.mjs"),{exercise}=await import("/installed.mjs");
				return exercise(PhpWeb,mode,program,files,async file=>{
					const r=await fetch("/"+file);if(!r.ok)throw new Error(file+": "+r.status);return new Uint8Array(await r.arrayBuffer());
				});
			}
		});
		assert.deepEqual(result,expected);runs.push({host: "Chromium",mode,...result});
	}
	const clients=Object.fromEntries(await Promise.all(["consumer.php","node.mjs","installed.mjs"].map(async n=>[n,sha256(await readFile(fixture(n)))])));
	await writeFile(resolve(destination),canonicalJson({candidate: corpusCandidate,profile,author,receipts,archives,install,clients,runs}),{flag: "wx"});
	console.log(author+": four relocated public Gauge executions passed");
}finally
{await rm(root,{recursive: true,force: true});}
