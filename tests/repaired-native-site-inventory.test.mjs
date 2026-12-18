/** @file Check exact stock SDK installations, independently of a green producer or a sibling package. */
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson} from "../src/capsule/node.mjs";
import {installedNativeSiteInventory,repairedNativeSitePins} from "../scripts/lib/repaired-native-site-inventory.mjs";
import {repairedSiteOrigin,repairedSitePositions} from "../scripts/lib/repaired-native-site-installs.mjs";
for(const [suite,{hosted}] of Object.entries(repairedNativeSitePins))
	test(suite+": relocated stock installs and uncached authors on the pinned candidate",async()=>{
		const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-sites-"+suite+".json",import.meta.url)),r=JSON.parse(raw);
		const ids=await installedNativeSiteInventory(suite,raw,new Set());
		assert.deepEqual(ids,r.positions);await assert.rejects(installedNativeSiteInventory(suite,raw,new Set([ids[0]])));
		const lane=repairedSiteOrigin(suite,hosted.run,hosted.job);
		for(const mutate of [
			v=>{v.installs[2]=v.installs[1];},v=>{delete v.installs[0].relocated.config;}
			, v=>{v.captures[2].author=v.captures[0].author;}
			, v=>{v.installs[0].reoccupied.pkg.stdout=v.rows[0].binding;}
			, v=>{v.hosted.attempt++;},v=>{v.positions=v.positions.slice(1);}]){
			const copy=structuredClone(r);mutate(copy);await assert.rejects(repairedSitePositions(copy,suite,lane));
			}
		const wrong=structuredClone(r);wrong.hosted.upload++;await assert.rejects(installedNativeSiteInventory(suite,canonicalJson(wrong),new Set()));
		if(suite==="specializations")
{const copy=structuredClone(r);delete copy.installs[0].controls;await assert.rejects(repairedSitePositions(copy,suite,lane));}
	});
