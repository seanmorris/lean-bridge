/** @file Preserve local package-manager inputs for the guarded PHP-Wasm replay. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

export const zendInstallerFiles=[
	"composer.json","composer.lock"
	, "node_modules/.package-lock.json","package-lock.json"
	, "vendor/autoload.php","vendor/composer/autoload_real.php"
	, "vendor/composer/autoload_static.php","vendor/composer/installed.json"
];

/**
 * Save the actual metadata before either placement runs, outside the installed application.
 *
 * @param root - Stock application directory.
 * @param inventory - Application-specific full file inventory.
 */
export async function captureZendInstallerFiles(root,inventory)
{
	const destination=process.env.LEAN_BRIDGE_ZEND_INSTALL_METADATA;
	if(!destination)return;
	const metadata={};
	for(const file of zendInstallerFiles)metadata[file]=await readFile(join(root,file),"utf8");
	const files=await inventory(root);
	await writeFile(destination,canonicalJson({files,metadata}),{flag: "wx"});
}

/**
 * Check both npm locks, including the transient loopback registry and every tarball.
 *
 * @param metadata - Original bytes from the installation.
 * @param npm - Accepted by-name resolution.
 */
function checkNpmLocks(metadata,npm)
{
	const names=Object.keys(npm.packages),urls=new Set();
	for(const name of ["package-lock.json","node_modules/.package-lock.json"])
	{
		const {lockfileVersion,packages}=JSON.parse(metadata[name]);
		assert.equal(lockfileVersion,3);
		if(name==="package-lock.json")
		{
			assert.deepEqual(packages[""].dependencies,npm.direct);
			delete packages[""];
		}
		assert.deepEqual(Object.keys(packages).sort(),names.map(n=>"node_modules/"+n).sort());
		for(const key of names)
		{
			const dep=packages["node_modules/"+key],pin=npm.packages[key];
			const {origin}=new URL(dep.resolved);
			assert.match(origin,/^http:\/\/127\.0\.0\.1:[1-9]\d*$/u);urls.add(origin);
			assert.equal(dep.resolved,origin+"/archives/"+pin.archive+".tgz");
			assert.deepEqual([dep.integrity,dep.version,dep.dependencies??{}],[pin.integrity,pin.version,pin.dependencies]);
		}
	}
	assert.equal(urls.size,1);
}

/**
 * Recheck generated metadata against the actual deployment, not just its filenames.
 *
 * @param capture - Full installation index and package-manager outputs.
 * @param capture.metadata - Exact text of the eight installer-generated files.
 * @param capture.files - Size and digest of every installed file.
 * @param stock - Resolved packages and both observed application placements.
 */
export function checkZendInstallerFiles({metadata,files},stock)
{
	assert.deepEqual(Object.keys(metadata).sort(),[...zendInstallerFiles].sort());
	for(const [file,text] of Object.entries(metadata))
		assert.deepEqual(files[file],{bytes: Buffer.byteLength(text),sha256: sha256(text)},file);
	const deployed=sha256(canonicalJson(files));
	for(const placement of Object.values(stock.placements))
	{
		assert.equal(placement.deployment,deployed);
		for(const page of placement.browser)for(const {path,...actual} of page.requests)
			assert.deepEqual(actual,files[path],path);
	}
	if(stock.files)assert.deepEqual(stock.files,files);
	checkNpmLocks(metadata,stock.npm);
	const manifest=JSON.parse(metadata["composer.json"]),lock=JSON.parse(metadata["composer.lock"]);
	const {config,name,repositories,require: direct}=manifest;
	assert.equal(name,"local/zend-consumer");
	assert.deepEqual(config,{platform: {php: "8.4.1"}});
	assert.deepEqual(direct,stock.composer.direct);
	// Composer Locker::getContentHash sorts its relevant keys and uses PHP's escaped slashes.
	const json=JSON.stringify({config,name,repositories,require: direct}).replaceAll("/","\\/");
	assert.equal(lock["content-hash"],createHash("md5").update(json).digest("hex"));
	const installed=JSON.parse(metadata["vendor/composer/installed.json"]);
	const names=Object.keys(stock.composer.packages).sort(),feeds=new Set();
	assert.deepEqual(repositories.pop(),{packagist: false});
	const declared=repositories.map(r=>r.package);
	for(const list of [declared,lock.packages,installed.packages])
	{
		assert.deepEqual(list.map(p=>p.name).sort(),names);
		for(const p of list)
		{
			const {version,shasum}=stock.composer.packages[p.name];
			assert.deepEqual([p.version,p.dist.type,p.dist.shasum],[version,"zip",shasum]);
			assert.deepEqual(p.dist,declared.find(row=>row.name===p.name).dist);
			const url=new URL(p.dist.url);
			assert.equal(url.protocol,"file:");assert.equal(url.host,"");
			assert.match(url.pathname,/\/feed\/(?:[a-f0-9]{64}|brick-math-1\.0\.0)\.zip$/u);
			feeds.add(new URL(".",url).href);
		}
	}
	assert.equal(feeds.size,1);
	const suffix=/ComposerAutoloaderInit([a-f0-9]{32})::getLoader/u.exec(metadata["vendor/autoload.php"])?.[1];
	assert.ok(suffix);
	const loaders={};
	for(const file of zendInstallerFiles.filter(n=>n.endsWith(".php")))
	{
		const text=metadata[file],matches=[...text.matchAll(/Composer(?:AutoloaderInit|StaticInit)([a-f0-9]{32})/gu)];
		assert.ok(matches.length&&matches.every(m=>m[1]===suffix));
		loaders[file]=sha256(text.replaceAll(suffix,"<generated-id>"));
	}
	return loaders;
}
