/** @file Reconstruct the exact npm and Composer lock entries from the public archives, not the install log. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";

// Calculated from all receipt-named original tarballs and Composer ZIPs in both handoffs.
export const originalZendOwnerLocks=Object.freeze({
	"ordinary-full": "59d0c7942d1291ca30afd4ce6c5e64ea5271e937401bf00600ec355cd6b6bc57"
	, "ordinary-result-only": "93262aa4f78065cf6d5c82594e1aaaf429383da83d88818ef0de792dff61e546"
	, "reviewed-full": "40cb0fffc4eac0fc22e487780d6799e01b0182824232007613f0aeee9e174b26"
	, "reviewed-result-only": "1c950b0f522730d8f005277c9b9d2ea8073adf33107c5351849abd07fda83b52"
});

/**
 * Read the package locks from an installed ownership application.
 *
 * @param app - Installed application under review.
 */
export function installedZendOwnerPackageLocks(app)
{
	const {npm,composer}=app.installs.pair;
	return {receipts: {primary: app.receipt,peer: app.peerReceipt}
		, npm: Object.fromEntries(Object.entries(npm.packages).filter(([n])=>n!=="php-wasm"))
		, composer: Object.fromEntries(Object.entries(composer.packages).filter(([n])=>n!=="brick/math"))};
}

/**
 * Construct the expected ownership package locks for this route.
 *
 * @param base - Base package context for the ownership application.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param row - Recorded observations for one author route.
 */
export async function zendOwnerPackageLocks(base,route,row)
{
	const [author,...parts]=route.split("-"),mode=parts.join("-");
	assert.ok(["ordinary","reviewed"].includes(author)&&["full","result-only"].includes(mode));
	const receipts={},npm={},composer={};
	for(const [kind,dir] of [["primary","handoff"],["peer","checked-peer-handoff"]])
	{
		const root=join(base,"evidence",mode,author,dir);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
		assert.deepEqual(receipt,row[kind].receipt);assert.equal(result.receiptSha256,sha256(canonicalJson(receipt)));
		receipts[kind]=result.receiptSha256;
		for(const p of receipt.packages)
		{
			assert.equal(p.artifacts.length,1);
			const [artifact]=p.artifacts,data=await readFile(join(root,artifact.path));
			assert.deepEqual([data.length,sha256(data)],[artifact.bytes,artifact.sha256]);
			if(p.ecosystem==="composer")
			{
				assert.equal(p.role,"api");const files=readClosedPackageZip(data),m=JSON.parse(files.get("composer.json"));
				assert.deepEqual([m.name,m.version,m.require],[p.name,p.version,{"brick/math": "1.0.0",php: ">=8.4 <8.5"}]);
				assert.ok(!Object.hasOwn(composer,m.name));composer[m.name]={version: m.version,shasum: createHash("sha1").update(data).digest("hex")};
			}else
			{
				assert.equal(p.ecosystem,"npm");assert.ok(["component","runtime"].includes(p.role));
				const files=readClosedPackageTarGz(data,{root: "package",maxInput: 24<<20,maxBytes: 72<<20}),m=JSON.parse(files.get("package.json"));
				assert.deepEqual([m.name,m.version],[p.name,p.version]);
				const e={
					version: m.version
					, archive: artifact.sha256
					, integrity: "sha512-"+createHash("sha512").update(data).digest("base64")
					, dependencies: m.dependencies??{}
					, files: sha256(JSON.stringify([...files.keys()].sort().map(k=>[k,sha256(files.get(k))])))};
				if(Object.hasOwn(npm,m.name))
				{assert.equal(p.role,"runtime");assert.deepEqual(npm[m.name],e);}
				else npm[m.name]=e;
			}
		}
	}
	assert.deepEqual([Object.keys(npm).length,Object.keys(composer).length],[3,2]);
	return {receipts,npm,composer};
}

/**
 * Compare installed package locks with the expected release.
 *
 * @param app - Installed application under review.
 * @param locks - Expected package lock records.
 */
export function matchZendOwnerPackageLocks(app,locks)
{
	assert.deepEqual([app.receipt,app.peerReceipt],[locks.receipts.primary,locks.receipts.peer]);
	for(const kind of ["primary","pair"])
	{
		const install=app.installs[kind],names=Object.keys(install.npm.direct);
		assert.equal(names.length,kind==="primary"?1:2);
		for(const [manager,external] of [["npm","php-wasm"],["composer","brick/math"]])
		{
			const {packages}=install[manager],local=Object.keys(packages).filter(n=>n!==external).sort();
			if(kind==="pair")assert.deepEqual(local,Object.keys(locks[manager]).sort());
			for(const name of local)
			{assert.ok(Object.hasOwn(locks[manager],name));assert.deepEqual(packages[name],locks[manager][name]);}
		}
	}
}
