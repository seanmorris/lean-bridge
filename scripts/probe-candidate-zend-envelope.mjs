/** @file Probe the installed recursive field; this local diagnostic alone earns no matrix credit. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkEnvelope} from "./lib/candidate-recursive-envelope.mjs";
import {copiedEngineIntegrity,installEnvelopeNpmByName} from "./lib/candidate-zend-npm-install.mjs";
import {installZendComposerByName} from "./lib/candidate-zend-worker-deploy.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";

const [checkout,build,phpHost,phpTarball,out,...extra]=process.argv.slice(2);
assert.ok(checkout && build && phpHost && phpTarball && out && !extra.length);
const cwd=await realpath(checkout),source=await realpath(build),host=await realpath(phpHost),destination=resolve(out);
const upstream=await realpath(phpTarball);
process.chdir(cwd);
const load=n=>import(pathToFileURL(join(cwd,n))),run=promisify(execFile);
assert.equal((await run("git",["rev-parse","HEAD"])).stdout.trim(),corpusCandidate);
assert.equal((await run("git",["status","--porcelain","--untracked-files=no"])).stdout,"");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {brickMathRepository,composerFileUrl}=await load("tests/helpers/brick-math.mjs");
const {phpWasmInventory}=await load("tests/helpers/type-corpus-php-wasm-install.mjs");
const {runInstalledChromium}=await load("tests/helpers/javascript-wasm-installed-browser.mjs");
const release=join(source,"release");
const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});
const fact=JSON.parse(await readFile(join(source,"build.json")));
assert.deepEqual([fact.candidate,fact.receipt,fact.tree],[corpusCandidate,result.receiptSha256,receipt.source.treeSha256]);
const roots=await mkdtemp(join(tmpdir(),"recursive-php-client-"));
const expected="Envelope.tree: empty, depth 12, wrong field type rejected, recovery passed";
try
{
	const space=await statfs(roots);assert.ok(space.bavail*space.bsize>=2*1024**3,"reserve 2 GiB before installing both hosts");
	const client=join(roots,"client"),app=join(roots,"relocated"),feed=join(roots,"composer-feed"),home=join(roots,"composer-home");
	await mkdir(client);
	const archive=async p=>{
		const [a]=p.artifacts;
		assert.deepEqual([p.profile,p.target,p.artifacts.length],["php-wasm-copied-v1","php-wasm",1]);
		const bytes=await readFile(join(release,a.path));
		assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);
		return {name: p.name,version: p.version,bytes,sha256: a.sha256};
	};
	const roles=Object.fromEntries(receipt.packages.map(p=>[p.role,p]));
	assert.deepEqual(Object.keys(roles).sort(),["api","component","runtime"]);assert.equal(receipt.packages.length,3);
	const component=await archive(roles.component),runtime=await archive(roles.runtime),api=await archive(roles.api);
	assert.deepEqual(fact.archives,{component: component.sha256,runtime: runtime.sha256,api: api.sha256});
	const packed=readClosedPackageTarGz(component.bytes,{root: "package"}),model=JSON.parse(packed.get("compiled/model.json"));
	assert.deepEqual(model.bindingIr,JSON.parse(packed.get("compiled/binding-ir.json")));
	assert.deepEqual(fact.sites,checkEnvelope(model.bindingIr));
	assert.ok(["ordinary-source","reviewed-ir"].includes(fact.route));
	assert.deepEqual([model.schemaVersion,model.profile,model.pointerBits,model.exports.length],[fact.route==="reviewed-ir"?5:4,"php-wasm-copied-v1",32,18]);
	const hostLock=JSON.parse(await readFile(join(host,"../.package-lock.json"))).packages["node_modules/php-wasm"];
	assert.deepEqual([hostLock.version,hostLock.integrity],["0.1.0",copiedEngineIntegrity]);
	const manifestBytes=await readFile(join(host,"package.json"));
	const npm=await installEnvelopeNpmByName(client,[component,runtime],{
		manifestBytes
		, manifest: JSON.parse(manifestBytes)
		, inventory: await phpWasmInventory(host)
		, bytes: await readFile(upstream)
	});
	const composer=await installZendComposerByName({app: client,archives: [api],feed,home,brickMathRepository,composerFileUrl});
	await rename(client,app);await rm(feed,{recursive: true});await rm(home,{recursive: true});
	const runs=[];
	const fixtures=new URL("../tests/fixtures/candidate-zend-envelope/",import.meta.url);
	const program=await readFile(new URL("consumer.php",fixtures),"utf8"),driver=await readFile(new URL("installed.mjs",fixtures));
	const nodeDriver="tests/fixtures/php-wasm-sync-io-probe/installed-node.mjs";
	assert.equal((await run("git",["show",corpusCandidate+":"+nodeDriver])).stdout,await readFile(nodeDriver,"utf8"));
	await copyFile(nodeDriver,join(app,"installed-node.mjs"));await writeFile(join(app,"installed.mjs"),driver,{flag: "wx"});
	const names=[component.name,runtime.name];
	const imports=Object.fromEntries(names.map(n=>[n,"/node_modules/"+n+"/index.mjs"]));
	await writeFile(join(app,"index.html"),'<link rel="icon" href="data:,"><script type="importmap">'+JSON.stringify({imports})+'</script>',{flag: "wx"});
	const vendors=[];
	/**
	 * Inspect installed Composer files under the vendor directory.
	 *
	 * @param path - Path relative to the vendor directory.
	 */
	async function walk(path)
	{
		for(const e of await readdir(join(app,"vendor",path),{withFileTypes: true}))
		{
			const f=join(path,e.name);
			if(e.isDirectory())await walk(f);
			else
			{assert.ok(e.isFile());vendors.push(f);}
		}
	}
	await walk("");vendors.sort();
	for(const strict of [true,false])
	{
		const caller=program.replace("declare(strict_types=1);","declare(strict_types="+Number(strict)+");");
		assert.ok(caller.includes("declare(strict_types="+Number(strict)+");"));await writeFile(join(app,"consumer.php"),caller);
		for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])
		{
			const opts={cwd: app,env: {PATH: "/no-producer-tools"},timeout: 90000};
			const n=await run(process.execPath,["installed-node.mjs",mode,loading],opts);
			assert.equal(n.stderr,"");assert.equal(n.stdout.trim(),expected);
			runs.push({host: "Node",mode,loading,strict,observed: n.stdout.trim()});
			const observed=await runInstalledChromium({
				root: roots
				, consumer: app
				, names
				, assembledDirectory: app
				, isolated: false
				, timeoutMs: 90000
				, argument: {mode,loading,program: caller,vendors}
				, evaluate: async({mode,loading,program,vendors})=>{
					const {PhpWeb}=await import("/node_modules/php-wasm/PhpWeb.mjs");
					const {runInstalled}=await import("/installed.mjs");
					const vendor=mode==="composer"?await Promise.all(vendors.map(async f=>{
						const r=await fetch("/vendor/"+f);if(!r.ok)throw new Error("Missing "+f);
						return [f,new Uint8Array(await r.arrayBuffer())];
					})):null;
					return runInstalled({Host: PhpWeb,loading,program,vendor});
				}
			});
			assert.equal(observed,expected);runs.push({host: "Chromium",mode,loading,strict,observed});
		}
	}
	await writeFile(destination,canonicalJson({
		scope: "php-wasm-recursive-field-named-install"
		, ...fact
		, npm
		, composer
		, caller: sha256(program)
		, driver: sha256(driver)
		, runs}),{flag: "wx"});
	console.log(fact.route+": "+runs.length+" public PHP-Wasm field calls passed");
}finally
{await rm(roots,{recursive: true,force: true});}
