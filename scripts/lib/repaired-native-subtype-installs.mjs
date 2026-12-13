/** Bind the independent native clients to both stock SDK interfaces and to the exact original uploader. */
import assert from "node:assert/strict";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {stockSubtypePositions,checkStockSubtypeObservations} from "./successor-subtype-upload.mjs";
import {nativeSubtypeControl,repairedNativeSubtypeInputs,repairedNativeSubtypeCalls} from "./repaired-native-subtype-controls.mjs";
import {checkStockSubtype} from "./successor-native-subtype.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hosts=["c","cpp"],routes=["ordinary","reviewed"];
const compilers={c:{command:"/usr/bin/cc",sha256:"1b99826121ae6682a634e5efe09bd3e3df58ce58e0b28f849114ab5b89139c26",version:"13.3.0"},
	cpp:{command:"/usr/bin/c++",sha256:"1353e9bdd29a7295c7226bf6c63abccce056d8cac31f112e5cdbecc3f28c2769",version:"13.3.0"}};
export async function checkNativeSubtypeDelivery(current,r){
	const old=await nativeSubtypeControl(),repair=current.candidate===workshopPackageProduct;
	const ids=stockSubtypePositions(old);
	if(repair){
		assert.deepEqual([current.scope,current.verifier,current.hosted.attempt],["repaired-stock-c-family-callback-subtypes","e4ecf5a8fa7704b0bc707603bd052027c7bd557f",1]);
		for(const k of ["run","job"])assert.ok(Number.isSafeInteger(current.hosted[k])&&current.hosted[k]>0&&current.hosted[k]!==old.hosted[k]);
		repairedNativeSubtypeInputs(old,{product:current.candidate,...current});assert.deepEqual(checkStockSubtypeObservations(current),ids);
		for(const t of current.trials)for(const route of routes)repairedNativeSubtypeCalls(old,t.pass,route,t.packs[route],current.observations[t.pass].traces[route]);
	}else assert.deepEqual(current,old);
	assert.deepEqual([r.scope,r.product,r.producer,r.hosted,r.log,r.image,r.compilers],["independent-c-cpp-callback-subtype-installations",current.candidate,hash(current),current.hosted,current.log,nativeUnitImage,compilers]);
	assert.deepEqual(r.rows.map(x=>[x.route,x.profile]),routes.flatMap(route=>hosts.map(h=>[route,h])));
	for(const {route,profile:h,upload,row,trial} of r.rows){
		const p=current.trials[0].packs[route],f=p.packs[h];assert.deepEqual(upload,current.hosted.uploads["first-"+route]);
		assert.deepEqual(row,{profile:h,path:route,callbackSubtype:true,archive:f.archive,caller:f.caller,receipt:p.receipt,manifest:f.manifest,
			binding:p.binding,runtime:p.runtime,checks:f.checks,libraries:Object.keys(f.libraries).sort(),stdout:sha256("callback-subtype-native-ok:"+f.checks+"\n")});
		checkStockSubtype(trial,row,f.libraries);
		for(const pass of ["first","second"])for(const k of ["archive","caller","receipt","manifest","binding","unchangedExecutables","buildTree","installed","relocated","reoccupied"])
			assert.deepEqual(trial[k],current.observations[pass].traces[route][h][k]);
	}
	return ids;
}
