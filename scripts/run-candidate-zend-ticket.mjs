/** @file Exercise direct Ticket callbacks in Node and Chromium after named downstream installs. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {ticketTrees as trees} from "./lib/candidate-zend-ticket-reports.mjs";
import {installTicketNpm} from "./lib/candidate-zend-ticket-npm.mjs";
import {installZendComposerByName} from "./lib/candidate-zend-worker-deploy.mjs";

const [checkout,releasePath,hostPath,tarball,route,out,...extra]=process.argv.slice(2);
assert.ok(checkout && releasePath && hostPath && tarball && Object.hasOwn(trees,route) && out && !extra.length);
const cwd=await realpath(checkout),release=await realpath(releasePath),host=await realpath(hostPath),upstream=await realpath(tarball),dest=resolve(out);
process.chdir(cwd);
const run=promisify(execFile),load=p=>import(pathToFileURL(join(cwd,p)));
assert.equal((await run("git",["rev-parse","HEAD"])).stdout.trim(),corpusCandidate);
assert.equal((await run("git",["status","--porcelain","--untracked-files=no"])).stdout,"");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {brickMathRepository,composerFileUrl}=await load("tests/helpers/brick-math.mjs");
const {phpWasmInventory}=await load("tests/helpers/type-corpus-php-wasm-install.mjs");
const {checkTicketExchangePositions}=await load("tests/helpers/staged-quote-project.mjs");
const {runInstalledChromium}=await load("tests/helpers/javascript-wasm-installed-browser.mjs");
const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});
assert.equal(receipt.source.treeSha256,trees[route]);
const archives={};
for(const p of receipt.packages)
{
	assert.deepEqual([p.profile,p.target,p.artifacts.length],["php-wasm-copied-v1","php-wasm",1]);
	const [a]=p.artifacts,bytes=await readFile(join(release,a.path));
	assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);
	assert.ok(!Object.hasOwn(archives,p.role));archives[p.role]={name: p.name,version: p.version,sha256: a.sha256,bytes};
}
assert.deepEqual(Object.keys(archives).sort(),["api","component","runtime"]);
assert.equal(archives.api.name,"example/tariff-quotes");
const root=await mkdtemp(join(tmpdir(),"named-ticket-"));
try
{
	const space=await statfs(root);assert.ok(space.bavail*space.bsize>=2*1024**3);
	const client=join(root,"client"),app=join(root,"moved"),feed=join(root,"feed"),home=join(root,"composer-home");
	await mkdir(client);
	const npm=await installTicketNpm(client,[archives.component,archives.runtime],{bytes: await readFile(upstream)
		, manifest: JSON.parse(await readFile(join(host,"package.json")))
		, inventory: await phpWasmInventory(host)});
	const composer=await installZendComposerByName({app: client,feed,home,archives: [archives.api],brickMathRepository,composerFileUrl});
	await rename(client,app);await rm(feed,{recursive: true});await rm(home,{recursive: true});
	const compiled=join(app,"node_modules",archives.component.name,"compiled");
	const model=JSON.parse(await readFile(join(compiled,"model.json"))),ir=JSON.parse(await readFile(join(compiled,"binding-ir.json")));
	checkTicketExchangePositions(ir);assert.deepEqual(ir,model.bindingIr);
	assert.deepEqual([model.schemaVersion,model.profile,model.pointerBits,model.exports.length],[7,"php-wasm-copied-v1",32,10]);
	const fixture=n=>new URL("../tests/fixtures/candidate-zend-ticket/"+n,import.meta.url);
	const code=await readFile(fixture("consumer.php"),"utf8"),driver=await readFile(fixture("installed.mjs"));
	await writeFile(join(app,"installed.mjs"),driver,{flag: "wx"});
	await copyFile(join(cwd,"tests/fixtures/php-wasm-sync-io-probe/installed-node.mjs"),join(app,"installed-node.mjs"));
	const names=[archives.component.name,archives.runtime.name],imports=Object.fromEntries(names.map(n=>[n,"/node_modules/"+n+"/index.mjs"]));
	await writeFile(join(app,"index.html"),'<link rel="icon" href="data:,"><script type="importmap">'+JSON.stringify({imports})+'</script>');
	const vendors=[];
	/**
	 * List regular Composer vendor files for the interpreter's virtual filesystem.
	 *
	 * @param sub - Relative directory inside vendor.
	 */
	async function walk(sub)
	{
		for(const e of await readdir(join(app,"vendor",sub),{withFileTypes: true}))
		{
			const n=join(sub,e.name);if(e.isDirectory())await walk(n);else
			{assert.ok(e.isFile());vendors.push(n);}
		}
	}
	await walk("");vendors.sort();
	const runs=[],expected=[["0","42","42"],["71","4294967295","4294967295"]];
	for(const strict of [true,false])
	{
		const program=code.replace("declare(strict_types=1);","declare(strict_types="+Number(strict)+");");
		assert.ok(program.includes("declare(strict_types="+Number(strict)+");"));await writeFile(join(app,"consumer.php"),program);
		for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])
		{
			const {stdout,stderr}=await run(process.execPath,["installed-node.mjs",mode,loading],{cwd: app,env: {PATH: "/no-producer-tools"},timeout: 90000});
			assert.equal(stderr,"");const node=JSON.parse(stdout);assert.deepEqual(node,expected);
			runs.push({host: "Node",strict,mode,loading,observed: node});
			const output=await runInstalledChromium({root
				, consumer: app
				, names
				, assembledDirectory: app
				, isolated: false
				, timeoutMs: 90000
				, argument: {program,mode,loading,vendors}
				, evaluate: async({program,mode,loading,vendors})=>{
					const {PhpWeb}=await import("/node_modules/php-wasm/PhpWeb.mjs");
					const {runInstalled}=await import("/installed.mjs");
					const vendor=mode==="composer"?await Promise.all(vendors.map(async file=>{
						const r=await fetch("/vendor/"+file);if(!r.ok)throw new Error("Missing "+file);
						return [file,new Uint8Array(await r.arrayBuffer())];
					})):null;
					return runInstalled({Host: PhpWeb,program,loading,vendor});
				}
			});
			const browser=JSON.parse(output);assert.deepEqual(browser,expected);runs.push({host: "Chromium",strict,mode,loading,observed: browser});
		}
	}
	await writeFile(dest,canonicalJson({scope: "php-wasm-ticket-named-install"
		, candidate: corpusCandidate
		, route
		, tree: trees[route]
		, receipt: result.receiptSha256
		, archives: Object.fromEntries(Object.entries(archives).map(([k,a])=>[k,a.sha256]))
		, npm
		, composer
		, caller: sha256(code)
		, driver: sha256(driver)
		, runs}),{flag: "wx"});
	console.log(route+": "+runs.length+" named PHP-Wasm Ticket calls passed");
}finally
{await rm(root,{recursive: true,force: true});}
