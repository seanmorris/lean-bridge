/** @file Pin the repaired Python build and authenticate all twelve CLI calls against the original job log. */
import assert from "node:assert/strict";
import {pythonWorkerSpec} from "./candidate-python-worker-replay.mjs";
import {checkTrialBuildOrder} from "./candidate-trial-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedPythonWorkerProducer="041b343caabd3782ef515be9a2d942f07b15c2b6";
export const repairedPythonWorkerSpec={...pythonWorkerSpec
	, verifier: repairedPythonWorkerProducer
	, tag: "ci/vo1224-repaired-python-workers/"
	, uploads: {wheels: ["python-worker-wheels-"+workshopPackageProduct+"-",144]}
	, checkOrder: events=>{
		const {groups,start,finish}=pythonWorkerSpec,result=checkTrialBuildOrder(events,groups,start,finish),captures={};
		let previous=-1;
		for(const floor of ["311","312"])
		{
			captures[floor]={};for(const pass of ["first","second"])
			{
				const prefix="Worker CLI builds "+floor+" "+pass+" ",marker=events.filter(s=>s.startsWith(prefix));
				assert.equal(marker.length,1);const id=marker[0].slice(prefix.length);assert.match(id,/^[a-f0-9]{64}$/u);
				const first=events.indexOf("CPython "+floor+"/"+pass+": "+start),at=events.indexOf(marker[0]),last=events.findIndex(s=>s.startsWith("CPython "+floor+"/"+pass+" verified "));
				assert.ok(previous<first&&first<at&&at<last);previous=last;captures[floor][pass]=id;
			}
		}
		assert.equal(events.filter(s=>s.startsWith("Worker CLI builds ")).length,4);return {...result,captures};
	}
};
