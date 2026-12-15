/** @file Pin the original hosted Ruby worker job and check the order of its real CLI observations. */
import assert from "node:assert/strict";
import {checkTrialBuildOrder} from "./candidate-trial-origin.mjs";
import {rubyWorkerSpec} from "./candidate-ruby-worker-trials.mjs";
export const repairedRubyWorkerProducer="81d1e227b5cb3b590e708062ed0046ab796db0a6";
export const repairedRubyWorkerSpec={...rubyWorkerSpec
	, verifier: repairedRubyWorkerProducer,tag: "ci/vo1224-repaired-ruby-workers/"
	, checkOrder: events=>{
		const {group,start,finish}=rubyWorkerSpec,result=checkTrialBuildOrder(events,[group],start,finish),captures={};
		assert.equal(events.filter(s=>s.startsWith("Ruby worker CLI builds ")).length,2);
		for(const pass of ["first","second"])
		{
			const prefix="Ruby worker CLI builds "+pass+" ",m=events.filter(s=>s.startsWith(prefix));assert.equal(m.length,1);
			const at=events.indexOf(m[0]),id=m[0].slice(prefix.length);assert.match(id,/^[a-f0-9]{64}$/u);
			assert.ok(events.indexOf(group+"/"+pass+": "+start)<at&&at<events.findIndex(s=>s.startsWith(group+"/"+pass+" verified ")));captures[pass]=id;
		}
		return {...result,captures};
	}
};
