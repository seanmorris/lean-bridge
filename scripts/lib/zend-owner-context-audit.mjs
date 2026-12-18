/** @file Audit the complete two-owner reports across releases, not just their public return values. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {summarizeZendOwners,compareZendOwnerBuilds,zendOwnerOrigin} from "./repaired-zend-owner-builds.mjs";
const hash=v=>sha256(canonicalJson(v));
export const zendOwnerRepairReport="e0b609e8ba934db1b255a3e0b029350d7748b2942e29174d858a130d769eec4f";
const components=["owned-checked-record-peer","owned-php-wasm-checked-record","owned-php-wasm-checked-record-result-only"];
const files=["compiled/artifacts.json","compiled/php-wasm-component.json","index.mjs","package.json"];
const composer=["composer.json","lean-bridge/compiled-package.json"];
const requests=new Set([
	"contexts-bundled/consumer.mjs"
	, "vendor/autoload.php"
	, "vendor/composer/autoload_real.php"

	, "vendor/composer/autoload_static.php"
	, "vendor/composer/installed.json"
	, ...components.flatMap(c=>composer.map(f=>"vendor/lean-bridge-test/"+c+"/"+f))]);
/**
 * Classify an ownership context change by its path.
 *
 * @param keys - Path segments leading to the changed value.
 * @param current - Current ownership context under review.
 */
function category(keys,current)
{
	const path=keys.map(k=>typeof k==="number"?"[]":k).join(".");
	if(path==="browser.bundleSha256")return "bundle";
	if(/^browser\.observations\.\[\]\.executions\.\[\]\.requests\.\[\]\.(bytes|sha256)$/u.test(path))
	{
		const req=current.browser.observations[keys[2]].executions[keys[4]].requests[keys[6]];
		assert.ok(requests.has(req.path),"unexpected changed browser asset: "+req.path);
		return "request:"+req.path;
	}
	if(path==="installed.deployment")return "deployment directory";
	if(/^installed\.archives\.\[\]\.(bytes|sha256)$/u.test(path))return "installed archives";
	if(/^installed\.composerEvidence\.(installed|lock)\.packages\.\[\]\.(dist\.url|extra\.lean-bridge\.componentIdentity)$/u.test(path)
		||/^installed\.composerEvidence\.manifest\.repositories\.\[\]\.package\.(dist\.url|extra\.lean-bridge\.componentIdentity)$/u.test(path)
		||path==="installed.composerEvidence.lock.content-hash")return "Composer lock and repository";
	for(const c of components)
	{
		const npm="node_modules/@lean-bridge-test/"+c,php="vendor/lean-bridge-test/"+c;
		if(path==="installed.npmLock.packages."+npm+".integrity")return "npm lock integrity";
		if(keys[0]==="installed"&&keys[1]==="installed"&&keys.length===5&&keys[4]==="sha256"
			&&(keys[2]===npm&&files.includes(keys[3])||keys[2]===php&&composer.includes(keys[3])))return "installed package metadata";
	}
	if(/^peer\.(cliBuild|repeatedCliBuild)\.(cache\.policy|configuration\.sources\.cache(Directory|Policy)|project|result\.output|result\.packages\.\[\]\.(bytes|sha256))$/u.test(path))return "cold build";
	if(/^peer\.(packageReceipt\.archives|reproducedArchives)\.\[\]\.(bytes|sha256)$/u.test(path)
		||/^peer\.packageSetReceipt\.packages\.\[\]\.artifacts\.\[\]\.(bytes|sha256)$/u.test(path)
		||path==="peer.verification.result.receiptSha256")return "archive receipts";
	if(path==="peer.receipt.phpHeadersSha256")return "compiler PHP headers identity";
	if(path==="peer.packageReceipt.componentIdentity")return "peer component identity";
	if(keys[0]==="peer"&&keys[1]==="packageReceipt"&&keys[2]==="files"&&keys.length===5)
	{
		if(["archives/lean-bridge-test-owned-checked-record-peer-1.0.0-php-wasm.zip","archives/lean-bridge-test-owned-checked-record-peer-1.0.0.tgz"].includes(keys[3])
			&&["bytes","sha256"].includes(keys[4]))return "archive receipts";
		if(keys[4]==="sha256"&&[...files.map(f=>"component/package/"+f),...composer.map(f=>"composer/"+f)].includes(keys[3]))return "packaged peer metadata";
	}
	assert.fail("Unexpected change to ownership context: "+JSON.stringify(keys));
}
/**
 * Find differences between two ownership contexts.
 *
 * @param prior - Original ownership context.
 * @param current - Current ownership context under review.
 */
export function diffZendOwnerContext(prior,current)
{
	const changes=[],counts={};
	const visit=(a,b,keys)=>{
		if(a===b)return;
		if(a!==null&&typeof a==="object")
		{
			assert.ok(b!==null&&typeof b==="object");assert.equal(Array.isArray(a),Array.isArray(b));
			if(Array.isArray(a))
			{assert.equal(a.length,b.length);a.forEach((v,i)=>visit(v,b[i],[...keys,i]));}
			else
			{const names=Object.keys(a).sort();assert.deepEqual(names,Object.keys(b).sort());for(const k of names)visit(a[k],b[k],[...keys,k]);}
		}else
		{
			assert.notEqual(a,null);assert.notEqual(b,null);assert.equal(typeof a,typeof b);
			const kind=category(keys,current);counts[kind]=(counts[kind]??0)+1;changes.push({keys,before: a,after: b});
		}
	};
	visit(prior,current,[]);
	return {before: hash(prior),after: hash(current),changed: changes.length,counts,delta: hash(changes)};
}
/**
 * Compare the original and repaired PHP-Wasm ownership reports.
 *
 * @param before - Original ownership report.
 * @param after - Repaired ownership report.
 */
export function auditZendOwnerContexts(before,after)
{
	assert.equal(hash(before),zendOwnerOrigin.report);assert.equal(hash(after),zendOwnerRepairReport);
	const old=summarizeZendOwners(before,false),fresh=summarizeZendOwners(after,true);compareZendOwnerBuilds(old,fresh);
	const rows={};
	for(const [i,g] of before.reports.entries())for(const [j,o] of g.observations.entries())
	{
		const route=(o.reviewed?"reviewed-":"ordinary-")+g.mode;
		const r=diffZendOwnerContext(o.crossRuntime,after.reports[i].observations[j].crossRuntime);
		assert.equal(r.changed,259);rows[route]={...r,calls: hash(fresh[route].calls)};
	}
	return {scope: "php-wasm-owned-context-byte-audit",originalReport: zendOwnerOrigin.report,repairedReport: zendOwnerRepairReport,rows};
}
