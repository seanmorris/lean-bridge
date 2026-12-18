/** @file Install one exact iterator release and exercise only its public PHP surface. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {pullsTrace} from "./lib/candidate-zend-pulls-check.mjs";
import {readClosedPackageZip} from "../tests/helpers/closed-package-zip.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";

const [checkout,release,phpHost,output,...extra] = process.argv.slice(2);
assert.ok(checkout && release && phpHost && output && !extra.length);
const cwd=await realpath(checkout),handoff=await realpath(release),host=await realpath(phpHost),out=resolve(output);
const load=path=>import(pathToFileURL(join(cwd,path))),run=promisify(execFile);
const fixture=name=>readFile(new URL("../tests/fixtures/candidate-zend-pulls/"+name,import.meta.url));
assert.equal((await run("git",["rev-parse","HEAD"],{cwd})).stdout.trim(),corpusCandidate);
assert.equal((await run("git",["status","--porcelain","--untracked-files=no"],{cwd})).stdout,"");
assert.equal(JSON.parse(await readFile(join(host,"package.json"))).version,"0.1.0");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {brickMathRepository,composerFileUrl}=await load("tests/helpers/brick-math.mjs");
const {exerciseInstalledIOBrowser}=await load("tests/helpers/php-wasm-io-installed-browser.mjs");
const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
const checkResult=s=>assert.deepEqual(JSON.parse(s),pullsTrace);
const root=await mkdtemp(join(tmpdir(),"pull-app-")),app=join(root,"app"),moved=join(root,"relocated"),feed=join(root,"feed"),home=join(root,"home");
try
{
	await mkdir(app);await mkdir(feed);await mkdir(home);
	const npm=[],archives={},checked={},installs=[],runs=[];
	let composer;
	for(const p of receipt.packages)
	{
		assert.equal(p.artifacts.length,1);
		const [a]=p.artifacts,bytes=await readFile(join(handoff,a.path)),path=join(feed,basename(a.path));
		assert.equal(sha256(bytes),a.sha256);assert.equal(bytes.length,a.bytes);
		await writeFile(path,bytes,{flag: "wx"});archives[p.name]=a.sha256;
		const files=p.ecosystem==="npm"?readClosedPackageTarGz(bytes,{root: "package"}):readClosedPackageZip(bytes);
		installs.push([p.name,p.ecosystem==="npm"?"node_modules":"vendor",files]);
		if(p.ecosystem==="npm") npm.push(path);
		else composer={...JSON.parse(files.get("composer.json")),dist: {type: "zip",url: composerFileUrl(path)}};
	}
	assert.deepEqual(Object.keys(archives).sort(),["@lean-bridge/php-wasm-copied-runtime","lean-bridge/ledger","php-wasm-ledger"]);
	await writeFile(join(app,"package.json"),canonicalJson({private: true,type: "module"}));
	const env={...process.env,HOME: home,COMPOSER_HOME: home,COMPOSER_DISABLE_NETWORK: "1",COMPOSER_ALLOW_SUPERUSER: "1",npm_config_cache: join(home,"npm")};
	await run("npm",["install","--offline","--ignore-scripts","--legacy-peer-deps","--no-fund","--no-audit",...npm],{cwd: app,env});
	await writeFile(join(app,"composer.json"),canonicalJson({
		name: "test/pulls"
		, require: {[composer.name]: composer.version}
		, config: {platform: {php: "8.4.1"}}
		, repositories: [{"packagist.org": false},await brickMathRepository(join(feed,"brick")),{type: "package",package: composer}]
	}));
	await run("composer",["--no-plugins","--no-scripts","--no-interaction","--no-cache","install","--prefer-dist"],{cwd: app,env});
	for(const [name,base,files] of installs)
	{
		for(const [f,b] of files) assert.deepEqual(await readFile(join(app,base,name,f)),b,name+"/"+f);
		checked[name]=files.size;
	}
	await symlink(host,join(app,"node_modules/php-wasm"),"dir");
	const nodeFile="tests/fixtures/php-wasm-sync-io-probe/installed-node.mjs";
	const nodeSource=(await run("git",["show",corpusCandidate+":"+nodeFile],{cwd})).stdout;
	assert.equal(nodeSource,await readFile(join(cwd,nodeFile),"utf8"));
	await copyFile(join(cwd,nodeFile),join(app,"installed-node.mjs"));
	const driver=await fixture("installed.mjs"),program=await fixture("consumer.php");
	await writeFile(join(app,"installed.mjs"),driver);
	await rename(app,moved);await rm(feed,{recursive: true});await rm(home,{recursive: true});
	for(const p of [app,feed,home]) await assert.rejects(lstat(p),{code: "ENOENT"});
	for(const strict of [true,false])
	{
		const code=program.toString().replace("declare(strict_types=1);","declare(strict_types="+Number(strict)+");");
		assert.ok(code.includes("declare(strict_types="+Number(strict)+");"));
		await writeFile(join(moved,"consumer.php"),code);
		for(const mode of ["embedded","composer"]) for(const loading of ["startup","lazy"])
		{
			const x=await run(process.execPath,["installed-node.mjs",mode,loading],{cwd: moved,env: {PATH: "/no-producer-tools"},timeout: 90000});
			assert.equal(x.stderr,"");checkResult(x.stdout.trim());runs.push({host: "Node",mode,loading,strict,result: JSON.parse(x.stdout)});
		}
		const browser=await exerciseInstalledIOBrowser({app: moved,host,t: {diagnostic: ()=>{}},checkResult});
		assert.equal(browser.length,4);
		for(const x of browser) runs.push({...x,strict,result: JSON.parse(x.result)});
	}
	assert.equal(new Set(runs.map(x=>[x.host,x.mode,x.loading,x.strict].join("/"))).size,16);
	await writeFile(out,canonicalJson({
		candidate: corpusCandidate
		, receipt: result.receiptSha256
		, archives
		, checked
		, client: {driver: sha256(driver),program: sha256(program),node: sha256(nodeSource)}
		, runs
	}),{flag: "wx"});
	console.log(result.receiptSha256,"16 relocated public iterator executions passed");
}
finally
{await rm(root,{recursive: true});}
