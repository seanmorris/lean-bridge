/** @file Prove managed build identities must match each route's and ecosystem's original checked-record contract. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {managedOwnerRoots} from "../scripts/lib/repaired-managed-owner-builds.mjs";
for(const [group,file,target] of [["dotnet","owned-nuget","nuget"],["jvm","owned-maven","maven"],["php","owned-native-php","php-native"],["wit","owned-wit-sites","wit-wasi"]])test(group+": distinguishes both builds and all four author/API variants",async()=>{
	const old=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/"+file+".json",import.meta.url)));
	const routes=group==="wit"?old.rows:old.routes,sites=group==="wit"?old.rows:old.sites.rows,rows=[routes,routes];
	const captures=["first","second"].map(pass=>Object.fromEntries(routes.map(({tree,receipt,route},i)=>[tree,{tree,receipt,binding: sites[i].binding,targets: [target],cache: {policy: "off",directory: null},author: sha256(pass+route+"src"),output: sha256(pass+route+"out")}])));
	managedOwnerRoots(group,rows,captures);const [a,b]=routes.map(s=>s.tree);
	for(const edit of [
		v=>{v[1][a].output=v[0][b].author;}
		, v=>{v[0][a].binding=v[1][b].binding;}
		, v=>{v[0][b].receipt=v[1][a].receipt;}
		, v=>{v[1][b].cache.policy="use";}
		, v=>{v[0][b].targets=["oci"];}
	]) {const bad=structuredClone(captures);edit(bad);assert.throws(()=>managedOwnerRoots(group,rows,bad));}
});
