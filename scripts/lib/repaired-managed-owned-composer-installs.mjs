/** @file Authenticate original Composer package resolution, native runtime, and strict and weak relocated callers. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedOwnedRoutes} from "./candidate-managed-owned-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=s=>assert.match(s,/^[a-f0-9]{64}$/u);
/**
 * Check both API variants and author routes against the actual hosted archive receipts.
 *
 * @param parent - Original producer receipt bytes.
 * @param c - Independent Composer consumer observations.
 * @param repair - Require the repaired product, not its historical controls.
 */
export function checkOwnedComposerInstalls(parent,c,repair)
{
	const p=JSON.parse(parent);assert.equal(parent.toString(),canonicalJson(p));
	if(!repair)assert.equal(sha256(parent),"c1a8cc34bd9f6d763a34160af652ed4cc72d7b76e34c0bd72b52567815cd8293");
	const product=repair?workshopPackageProduct:"226b7fe8db2bfef130b0587bcfabd9b218e1f759";
	assert.deepEqual([p.candidate,p.group,c.candidate,c.scope,c.parent],[product,"php",product,(repair?"repaired":"historical")+"-stock-owned-composer",sha256(parent)]);
	for(const rs of [p.routes,p.sites.rows,c.installs])assert.deepEqual(rs.map(v=>v.route),managedOwnedRoutes);
	for(const [i,{route,trace: t,receipt,upload}] of c.installs.entries())
	{
		const s=p.sites.rows[i],row=p.routes[i],full=route.endsWith("-full"),name="leanbridge/owned-checked-records"+(full?"":"-result-only"),checks=full?180:4;
		assert.deepEqual([receipt,receipt,row.tree,t.archive,t.runtime,t.api,upload],[s.receipt,row.receipt,s.tree,s.archive,s.runtime,s.api.interface,p.hosted.uploads[route].id]);
		assert.deepEqual([s.checks,row.checks],[checks,{"php-native": checks}]);assert.equal(row.packages.length,1);
		const [pkg]=row.packages;assert.deepEqual([pkg.name,pkg.version,pkg.target,pkg.ecosystem,pkg.runtimeIdentity,pkg.runtimeDelivery,pkg.requires,pkg.artifacts],
			[name,"1.0.0","php-native","composer",s.runtime,"embedded",[],[{path: "archives/"+name.replace("/","-")+"-1.0.0-linux-x86_64.zip",bytes: s.archiveBytes,sha256: s.archive}]]);
		assert.match(t.image,/^sha256:[0-9a-f]{64}$/u);hash(t.inner);hash(t.component);
		const names=Object.keys(t.native).sort(),prefix="native/linux-x64/";assert.equal(names.length,5);
		assert.match(names[0],/^native\/linux-x64\/libcomponent_[0-9a-f]{20}\.so$/u);
		assert.deepEqual(names.slice(1),["libgmp-lean-bridge.so.10","liblean_bridge_native.so","libleanshared.so","libowned_checked_records_php.so"].map(v=>prefix+v));
		assert.equal(t.native[names[0]].sha256,t.component);
		for(const v of Object.values(t.native))
		{hash(v.sha256);assert.ok(Number.isSafeInteger(v.bytes)&&v.bytes>0);}
		assert.deepEqual(t.sources,{weak: s.caller.installed,strict: full?"670d704e0ec82f8b94656227758170c37f22b4d85ddabc9e373a00200df4dc56":"9d1cf017b9dc1370035bd240cb5314e5bd5a69c652cf8d3d4b63d3af5660748a"});
		const expected={api: t.api,component: t.component,stdout: "owned-checked-record-"+(full?"":"result-only-")+"php-native:"+checks+"\n"},modes={weak: expected,strict: expected};
		assert.deepEqual(t.calls,{
			direct: {[name]: "1.0.0"}
			, resolved: {[name]: "1.0.0","brick/math": "1.0.0"}
			, php: "8.3.6"
			, phpSha256: "b64619982b3acf737cac1db606aab2ca1b6779b6f341f94eea8450597dcd1291"
			, composerSha256: "5cf51f9912671912136317d889df7a5b8219f2a77f2b311b9a100989106847e2"
			, observations: {installed: modes,relocated: modes}
		});
	}
}
