/** @file Diagnostic only: install the exact local archives, then run typed PHP callers without Lean. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdtemp,readFile,realpath,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {ticketTrees as trees} from "./lib/candidate-zend-ticket-reports.mjs";

const [checkout,releasePath,phpHost,route,out,...extra]=process.argv.slice(2);
assert.ok(checkout && releasePath && phpHost && Object.hasOwn(trees,route) && out && !extra.length);
const cwd=await realpath(checkout),release=await realpath(releasePath),host=await realpath(phpHost),destination=resolve(out);
const shell=promisify(execFile),load=p=>import(pathToFileURL(join(cwd,p)));
process.chdir(cwd);
assert.equal((await shell("git",["rev-parse","HEAD"])).stdout.trim(),corpusCandidate);
assert.equal((await shell("git",["status","--porcelain","--untracked-files=no"])).stdout,"");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {readVerifiedPhpWasmCopiedPackageSet}=await load("src/release/php-wasm-copied-package.mjs");
const {checkTicketExchangePositions}=await load("tests/helpers/staged-quote-project.mjs");
const {copyPackageSetHandoff}=await load("tests/helpers/package-set.mjs");
const {bindPhpWasmReceiptArchives,installPhpWasmGraphPackages}=await load("tests/helpers/php-wasm-graph-packages.mjs");
const output=join(release,"packages/php-wasm"),verified=await readVerifiedPhpWasmCopiedPackageSet(output);
const root=await mkdtemp(join(tmpdir(),"ticket-client-"));
try
{
	const space=await statfs(root);assert.ok(space.bavail*space.bsize>=2*1024**3);
	const handoff=join(root,"handoff");await copyPackageSetHandoff(release,handoff);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(receipt.source.treeSha256,trees[route]);
	const archiveRoot=await bindPhpWasmReceiptArchives(handoff,verified.report);
	const {deployment: app,archives}=await installPhpWasmGraphPackages({root
		, host
		, release: {...verified,output,archiveRoot}
		, diagnostic: m=>console.log(route+": "+m)});
	await rm(handoff,{recursive: true});
	const compiled=join(app,"node_modules/@example/tariff-quotes/compiled");
	const ir=JSON.parse(await readFile(join(compiled,"binding-ir.json"))),model=JSON.parse(await readFile(join(compiled,"model.json")));
	assert.deepEqual(ir,model.bindingIr);checkTicketExchangePositions(ir);
	assert.deepEqual([model.profile,model.pointerBits,model.exports.length],["php-wasm-copied-v1",32,10]);
	const fixture=n=>new URL("../tests/fixtures/candidate-zend-ticket/"+n,import.meta.url);
	const code=await readFile(fixture("consumer.php"),"utf8");
	await copyFile(join(cwd,"tests/fixtures/php-wasm-sync-io-probe/installed-node.mjs"),join(app,"installed-node.mjs"));
	await copyFile(fixture("installed.mjs"),join(app,"installed.mjs"));
	const runs=[];
	for(const strict of [true,false])
	{
		const client=code.replace("declare(strict_types=1);","declare(strict_types="+Number(strict)+");");
		assert.ok(client.includes("declare(strict_types="+Number(strict)+");"));await writeFile(join(app,"consumer.php"),client);
		for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])
		{
			const {stdout,stderr}=await shell(process.execPath,["installed-node.mjs",mode,loading],{cwd: app,env: {PATH: "/no-producer-tools"},timeout: 90000});
			assert.equal(stderr,"");
			const observed=JSON.parse(stdout);assert.deepEqual(observed,[["0","42","42"],["71","4294967295","4294967295"]]);
			runs.push({strict,mode,loading,observed});
		}
	}
	await writeFile(destination,canonicalJson({scope: "local-explicit-archive-diagnostic"
		, candidate: corpusCandidate
		, route
		, tree: trees[route]
		, receipt: result.receiptSha256
		, archives: archives.map(a=>({role: a.role,name: a.name,sha256: a.sha256}))
		, callerSha256: sha256(code)
		, runs}),{flag: "wx"});
	console.log(route+": "+runs.length+" installed Node/PHP-Wasm arrangements passed");
}finally
{await rm(root,{recursive: true,force: true});}
