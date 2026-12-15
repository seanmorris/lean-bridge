/** @file Derive managed Fin signatures and require both real, installed clients to agree after relocation. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directFinContract} from "./candidate-direct-fin.mjs";
import {managedFinHosts,managedFinObserved} from "./candidate-managed-direct-fin.mjs";
import {checkManagedPackageTrace} from "./candidate-managed-specialization-replay.mjs";

const hash=x=>sha256(canonicalJson(x)),names=Object.keys(directFinContract).map(n=>n.split(".").at(-1));
const big="Ljava/math/BigInteger;",str="Ljava/lang/String;",csBig="System.Numerics.BigInteger",csStr="System.String";
export const managedFinJarPath="org/leanbridge/native-fin/1.0.0/native-fin-1.0.0.jar";
export const managedFinBounds=Object.fromEntries(Object.entries(managedFinHosts).map(([h,v])=>[h,v.boundary]));
/**
 * Extract descriptors from a single compiled class; do not accept a source-level stub in its place.
 *
 * @param facade - Generated JVM facade.
 * @param listing - Compiled interface listing.
 */
export function managedFinJvmSurface(facade,listing)
{
	assert.ok(["org.leanbridge.native_fin.Api","org.leanbridge.native_fin.kotlin.Api"].includes(facade));
	assert.ok(listing.includes("public final class "+facade+" {"));const found={};
	for(const m of listing.matchAll(/^ {2}public ((?:static |final )*)([\w.]+) (\w+)\([^\n]*\);\n {4}descriptor: (\S+)$/gmu))
	{
		assert.ok(!Object.hasOwn(found,m[3]));assert.ok(m[1].includes("static"),m[3]);found[m[3]]=m[4];
	}
	assert.deepEqual(found,Object.fromEntries(names.map(n=>[n,n==="label"?"("+big+big+str+")"+str:"("+big+")"+big])));return found;
}
/**
 * Compare actual ECMA-335 method signatures and assembly digest with the opened NuGet receipt.
 *
 * @param row - Recorded observations for one author route.
 * @param pkg - Package record from the release receipt.
 */
export function checkFinClr(row,pkg)
{
	assert.equal(row.member,"lib/net8.0/LeanBridge.NativeFin.dll");assert.equal(row.assembly,pkg.api[row.member]);
	assert.deepEqual(row.methods,Object.fromEntries(names.map(n=>[n[0].toUpperCase()+n.slice(1),n==="label"?[csStr,csBig,csBig,csStr]:[csBig,csBig]])));return row;
}
/**
 * Check the compiler and runtime identities for managed Fin trials.
 *
 * @param t - Measured compiler and runtime versions.
 */
export function checkManagedFinTools(t)
{
	assert.match(t.java,/22\.0\.2/u);assert.match(t.javac,/22\.0\.2/u);assert.match(t.kotlinc,/kotlinc-jvm 2\.2\.0 /u);assert.ok(t.dotnet.includes("8.0.424"));
}
/**
 * Compare a managed Fin application with its selected build.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Producer record for the selected release.
 * @param packages - Packages supplied to the installed application.
 */
export function managedDirectFinTrial(t,route,pass,release,packages)
{
	assert.deepEqual([t.route,t.pass,t.release],[route,pass,release]);assert.deepEqual(Object.keys(t.clients).sort(),Object.keys(managedFinHosts).sort());
	const observations={};for(const [h,v] of Object.entries(managedFinHosts))
	{
		const client=t.clients[h],pkg=packages[v.target];checkManagedPackageTrace(h,client,pkg,managedFinJarPath,[v.source,v.boundary]);
		observations[h]=managedFinObserved(h,client);
	}
	return {semantic: hash({release,observations}),original: hash(t)};
}
