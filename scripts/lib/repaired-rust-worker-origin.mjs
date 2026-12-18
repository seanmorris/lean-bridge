/** @file Authenticate the repaired Rust worker job and its two original CLI observation digests. */
import assert from "node:assert/strict";
import {checkTrialBuildOrder} from "./candidate-trial-origin.mjs";
import {rustWorkerSpec} from "./candidate-rust-worker-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedRustWorkerProducer="2bfa3f1d86f22aadd200b70721732356ee884faa";
export const repairedRustWorkerSpec={...rustWorkerSpec
	, verifier: repairedRustWorkerProducer,tag: "ci/vo1224-repaired-rust-workers/"
	, uploads: {crates: ["rust-worker-crates-"+workshopPackageProduct+"-",112]}
	, checkOrder: events=>{
		const {group,start,finish}=rustWorkerSpec,result=checkTrialBuildOrder(events,[group],start,finish),captures={};
		assert.equal(events.filter(s=>s.startsWith("Rust worker CLI builds ")).length,2);
		for(const pass of ["first","second"])
		{
			const prefix="Rust worker CLI builds "+pass+" ",marks=events.filter(s=>s.startsWith(prefix));assert.equal(marks.length,1);
			const id=marks[0].slice(prefix.length);assert.match(id,/^[a-f0-9]{64}$/u);
			const at=events.indexOf(marks[0]);assert.ok(events.indexOf(group+"/"+pass+": "+start)<at&&at<events.findIndex(s=>s.startsWith(group+"/"+pass+" verified ")));
			captures[pass]=id;
		}
		return {...result,captures};
	}
};
