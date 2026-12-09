/** Authenticate immutable Dials build order and the closed set of observations from a relocated gem. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {dialsRoutes,rubyCursorBoundary} from "./candidate-dials.mjs";
export const rubyDialsProducer={verifier:"ba59c57f37fe2a231fa09aee85eaa2eacc417457",run:48358388342,job:148497812847};
export function rubyDialsOrder(events){
	const start="Starting independent Ruby Dials ",end="Installed independent Ruby Dials ",finish="Verified installed Ruby Dials groups: ";
	const relevant=events.filter(s=>s.startsWith(start)||s.startsWith(end)||s.startsWith(finish)),series={};let i=0;
	for(const r of dialsRoutes){
		series[r]=[];
		for(const p of ["first","second"]){
			const item=r+" "+p;assert.equal(relevant[i++],start+item);
			const prefix=end+item+" ",line=relevant[i++];assert.ok(line?.startsWith(prefix));
			const sum=line.slice(prefix.length);assert.match(sum,/^[a-f0-9]{64}$/u);series[r].push(sum);
		}
		assert.equal(...series[r]);
	}
	assert.notEqual(series[dialsRoutes[0]][0],series[dialsRoutes[1]][0]);const last=relevant[i++];assert.ok(last?.startsWith(finish));
	const comparison=last.slice(finish.length);assert.match(comparison,/^[a-f0-9]{64}$/u);assert.equal(i,relevant.length);
	return {series,comparison};
}
export function checkDialsInstall(observed,{gem,embeddedReceipt,runtimeIdentity,publicApi,original,boundary}){
	assert.match(observed.interpreter,/^[a-f0-9]{64}$/u);
	const runs={original:{client:original,observed:"",stdout:sha256(""),state:"closed"},
		boundary:{client:boundary,observed:rubyCursorBoundary,stdout:sha256(JSON.stringify(rubyCursorBoundary)+"\n"),state:"closed"}};
	assert.deepEqual(observed,{tool:["ruby","3.3.12"],interpreter:observed.interpreter,gem,embeddedReceipt,runtimeIdentity,publicApi,runs});
}
