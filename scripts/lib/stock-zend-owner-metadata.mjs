/** @file Bind Composer's generated browser responses to the two stock ownership installs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {zendInstallerFiles} from "./stock-zend-install-metadata.mjs";

const hash=value=>sha256(canonicalJson(value));
const served=zendInstallerFiles.filter(path=>path.startsWith("vendor/"));
const installed="vendor/composer/installed.json";

/**
 * Check what the installed PHP API loads against its own release, including
 * the peer's separate component and the shared runtime.
 *
 * @param pkg - Composer's installed package entry.
 * @param receipt - Authenticated Lean Bridge component receipt.
 * @param role - Primary or peer package.
 */
function checkApi(pkg,receipt,role)
{
	const component=receipt.packages.find(p=>p.role==="component");
	const bridge=pkg.extra["lean-bridge"];
	assert.deepEqual(pkg.require,{"brick/math": "1.0.0",php: ">=8.4 <8.5"});
	assert.deepEqual(pkg.autoload,{files: ["src/Api.php"]});
	assert.equal(bridge.namespace,role==="primary"?"LeanOwnedCheckedRecords":"LeanOwnedCheckedRecordsPeer");
	assert.equal(bridge.profile,"php-wasm-copied-loading-v1");
	assert.deepEqual(bridge.component,receipt.component);
	assert.match(bridge.componentIdentity,/^[0-9a-f]{64}$/u);
	assert.equal(bridge.runtimeIdentity,component.runtimeIdentity);
	assert.deepEqual(bridge.npm,{name: component.name,version: component.version});
}

/**
 * Reconstruct the shipped composer.json without Composer's install-only
 * fields. Bind even the peer's component ID to the original browser bytes.
 *
 * @param pkg - Installed Lean Bridge API entry.
 * @param groups - Browser runs from the retained application.
 */
function checkManifest(pkg,groups)
{
	const manifest={...pkg},path="vendor/"+pkg.name+"/composer.json";
	assert.equal(manifest.version_normalized,pkg.version+".0");
	for(const field of ["version_normalized","dist","installation-source","install-path"])delete manifest[field];
	const body=canonicalJson(manifest),expected={path,bytes: Buffer.byteLength(body),sha256: sha256(body)};
	const requests=groups.flat().flatMap(call=>call.requests).filter(request=>request.path===path);
	assert.ok(requests.length,"Missing browser manifest "+path);
	for(const request of requests)assert.deepEqual(request,expected,"Changed browser manifest "+path);
}

/**
 * Check the offline feed against both the installer and the release archives.
 *
 * @param text - Served Composer package list.
 * @param kind - Single package or peer application.
 * @param record - Verified release and its application observations.
 * @param shared - Packages installed in the standalone application.
 */
function checkPackages(text,kind,record,shared)
{
	const packages=record.app.installs[kind].composer.packages;
	const list=JSON.parse(text),feeds=new Set();
	assert.deepEqual(Object.keys(list).sort(),["dev","dev-package-names","packages"]);
	assert.equal(list.dev,true);
	assert.deepEqual(list["dev-package-names"],[]);
	assert.deepEqual(list.packages.map(p=>p.name),Object.keys(packages).sort());
	const apis=new Map();
	for(const role of kind==="pair"?["primary","peer"]:["primary"])
	{
		const api=record.row[role].receipt.packages.find(p=>p.role==="api");
		checkApi(list.packages.find(p=>p.name===api.name),record.row[role].receipt,role);
		apis.set(api.name,api.artifacts[0].sha256);
	}
	for(const p of list.packages)
	{
		const {version,shasum}=packages[p.name];
		assert.equal(p.version,version);
		assert.equal(p["install-path"],"../"+p.name);
		assert.equal(p["installation-source"],"dist");
		if(p.name==="brick/math")
		{
			assert.deepEqual(p.require,{php: "^8.2"});
			assert.deepEqual(p.autoload,{"psr-4": {"Brick\\Math\\": "src/"}});
		}
		const url=new URL(p.dist.url),feed=new URL(".",url).href;
		assert.match(feed,/^file:\/\/\/[^?#]+\/lb-stock-zend-owners-[a-zA-Z0-9]{6}\/(?:primary|pair)-feed\/$/u);
		assert.ok(feed.endsWith("/"+kind+"-feed/"));
		feeds.add(feed);
		const file=p.name==="brick/math"?"brick-math-1.0.0":apis.get(p.name);
		assert.ok(file);
		assert.deepEqual(p.dist,{type: "zip",url: feed+file+".zip",shasum});
		// The peer must not change the primary package or its math dependency.
		// Only the separately validated location of the local feed can differ.
		const entry={...p,dist: {...p.dist,url: file+".zip"}};
		if(kind==="primary")shared.set(p.name,entry);
		else if(shared.has(p.name))assert.deepEqual(entry,shared.get(p.name),"Changed shared package "+p.name);
		if(apis.has(p.name))checkManifest(p,record.app.stages.installed[kind==="primary"?"browser":"peerBrowser"]);
	}
	assert.equal(feeds.size,1);
	return [...feeds][0];
}

/**
 * Compare the PHP sources after factoring out the installation's class ID.
 *
 * @param metadata - Generated file contents.
 * @param templates - Previously observed loader digests.
 * @param key - Application and ownership mode.
 */
function checkLoaders(metadata,templates,key)
{
	const suffix=/ComposerAutoloaderInit([a-f0-9]{32})::getLoader/u.exec(metadata["vendor/autoload.php"])?.[1];
	assert.ok(suffix);
	const loaders={};
	for(const path of served.filter(path=>path!==installed))
	{
		const matches=[...metadata[path].matchAll(/Composer(?:AutoloaderInit|StaticInit)([a-f0-9]{32})/gu)];
		assert.ok(matches.length&&matches.every(m=>m[1]===suffix));
		loaders[path]=sha256(metadata[path].replace(/(Composer(?:AutoloaderInit|StaticInit))[a-f0-9]{32}/gu,"$1<generated-id>"));
	}
	if(!templates.has(key))templates.set(key,loaders);
	assert.deepEqual(loaders,templates.get(key));
}

/**
 * Recompute only responses for files generated during Composer installation.
 *
 * @param groups - Browser executions in the reference application.
 * @param metadata - Generated file contents.
 */
function applyResponses(groups,metadata)
{
	const seen=new Set();
	for(const calls of groups)for(const call of calls)
		for(const request of call.requests)
		{
			if(!served.includes(request.path))continue;
			const text=metadata[request.path];
			request.bytes=Buffer.byteLength(text);
			request.sha256=sha256(text);
			seen.add(request.path);
		}
	assert.deepEqual([...seen].sort(),[...served].sort());
}

/**
 * Reconstruct a fresh report from the authenticated release. Only four
 * generated Composer responses may differ in either browser application.
 *
 * @param name - Stage and route of the installer report.
 * @param raw - Complete original record, before any substitutions.
 * @param source - Fresh file reader or retained audit.
 * @param templates - Common loader bodies across both releases and authors.
 */
export async function reconcileZendOwnerRecord(name,raw,source,templates)
{
	const fresh=typeof source==="function",record=JSON.parse(raw);
	const {app}=record,{stages}=app;
	const metadata={},roots=new Set(),shared=new Map();
	if(!fresh)assert.ok(source.reports?.[name]?.metadata,"Missing ownership report "+name);
	assert.equal(hash(stages.installed),stages.relocated);
	for(const kind of ["primary","pair"])
	{
		const capture=fresh?JSON.parse(await source(name+"."+kind+".metadata")):null;
		const files=fresh?capture.metadata:source.reports[name].metadata[kind];
		const text=Object.fromEntries(served.map(path=>[path,files[path]]));
		if(fresh)for(const path of served)
			assert.deepEqual(capture.files[path],{bytes: Buffer.byteLength(text[path]),sha256: sha256(text[path])},path);
		const feed=checkPackages(text[installed],kind,record,shared);
		roots.add(new URL("../",feed).href);
		checkLoaders(text,templates,kind+"-"+app.route.slice(app.route.indexOf("-")+1));
		applyResponses(kind==="primary"?stages.installed.browser:stages.installed.peerBrowser,text);
		metadata[kind]=text;
	}
	assert.equal(roots.size,1);
	stages.relocated=hash(stages.installed);
	const observed=hash(record);
	if(fresh)assert.equal(sha256(await source(name)),observed,name+" changed");
	const result={baseline: sha256(raw),metadata,observed};
	if(!fresh)assert.deepEqual(result,source.reports[name]);
	return result;
}
