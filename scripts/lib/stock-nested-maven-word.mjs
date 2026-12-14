/** Join fresh Packet.word observations to their previously authenticated cold compiler captures. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nestedWordCaller,nestedWordOutput,nestedWordSite} from "./nested-maven-subtype-field.mjs";
import {nestedMavenStockInstalls} from "./stock-nested-maven-evidence.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
const routes=["ordinary","reviewed"],profiles=["java","kotlin"];
function original(parent,route){
	assert.equal(hash(parent),nestedMavenStockInstalls);assert.equal(parent.product,workshopPackageProduct);
	const rows=parent.routes.filter(r=>r.route===route&&r.mode==="full");assert.equal(rows.length,1);return rows[0];
}
export function summarizeWordRoute(parent,r){
	const {clients,scope,site,...prior}=r,base=original(parent,r.route),{clients:_old,scope:_scope,...expected}=base;
	assert.deepEqual(prior,expected);assert.equal(scope,"stock-installed-nested-maven-subtype-field");assert.deepEqual(site,nestedWordSite);
	return {route:r.route,origin:hash(base),site,clients};
}
export async function nestedWordKeys(parent,r,occupied){
	assert.deepEqual([r.product,r.scope,r.parent,r.routes.map(row=>row.route)],[workshopPackageProduct,"stock-maven-subtype-fields",nestedMavenStockInstalls,routes]);
	const ids=[];
	for(const row of r.routes){
		const base=original(parent,row.route),path=row.route==="ordinary"?"ordinary-source":"reviewed-ir";
		assert.equal(row.origin,hash(base));assert.deepEqual(row.site,nestedWordSite);
		assert.deepEqual(Object.keys(row.clients).sort(),profiles);
		for(const host of profiles){
			const output=nestedWordOutput(row.route);
			assert.deepEqual(row.clients[host],{source:sha256(await nestedWordCaller(host,row.route)),resolution:base.clients[host].resolution,image:recursiveJvmRuntimeImage,installed:output,relocated:output});
			assert.notEqual(row.clients[host].source,base.clients[host].source);
			const id=[host,"subtype",path,"field"].join("/");assert.ok(!occupied.has(id),"already counted: "+id);ids.push(id);
		}
	}
	return ids;
}
export async function installedNestedWordFields(parent,bytes,occupied){
	assert.equal(sha256(bytes),"7ccc17aefb2ef4c156465dde4fdd651bc95cf0c02dd8d4c4e366be2377c85f4c");
	return nestedWordKeys(JSON.parse(parent),JSON.parse(bytes),occupied);
}
