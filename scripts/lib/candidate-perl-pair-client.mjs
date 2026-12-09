/** Check the original Perl applications and bind their live module/XS origins to the installed inventory. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
export const pairRoles=["Runtime","Gauge","Inspector"],pairOrders=[["Gauge","Inspector"],["Inspector","Gauge"]];
const outputs={
	"installed.pl":"record identity, Math::BigInt copy, exception identity and cross-package last owner passed\n",
	"failures.pl":"partial result released the meter, invalid input made no call, foreign owner refused and binding remained usable\n"
};
export function checkPerlPairClient(row,client,order,arch,files){
	assert.ok(Object.hasOwn(outputs,client));assert.ok(pairOrders.some(o=>o.join("/")===order.join("/")));
	assert.deepEqual([row.client,row.order,row.output],[client,order,outputs[client]]);
	const paths=pairRoles.flatMap(r=>["LeanBridge/"+r+".pm","auto/LeanBridge/"+r+"/"+r+".so"]);
	assert.deepEqual(Object.keys(row.loaded).sort(),paths.sort());
	for(const path of paths){const f=files["lib/perl5/"+arch+"/"+path];assert.ok(f,path);assert.match(f.sha256,/^[a-f0-9]{64}$/u);assert.equal(row.loaded[path],f.sha256,path);}
}
export async function runPerlPairClients(call,arch,files,clients){
	const rows=[];
	for(const order of pairOrders)for(const client of Object.keys(outputs)){
		const row=JSON.parse(await call("installed-origin.pl",[client,...order]));
		checkPerlPairClient(row,client,order,arch,files);rows.push({...row,source:sha256(clients[client])});
	}
	return rows;
}
