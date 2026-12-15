/** @file Describe just the bounded sites that the original installed callers actually use. */
import assert from "node:assert/strict";

export const finLanguages={python: {target: "pypi",ext: "py",checks: 19},ruby: {target: "rubygems",ext: "rb",checks: 19},rust: {target: "cargo",ext: "rs",checks: 15}};
export const finBoundaryOutput="fin-bounds:10:2:2:8,9,0,8,4:0,1,2,3,4\n";
export const optionReplyClient={success: "option-fin-valid",checks: 8,boundary: "option-fin-bounds:6-refused:6-recovered:continuation-suppressed\n",module: "lean_finreplies"};
export const finLanguageRoutes=["ordinary","reviewed"];
export const finLanguageTrees={ordinary: "d825e98825844664aa57b252b6e791ceded43e82b803b9329ac8fddc695cf392",reviewed: "b4bb84bec167195871f8cc5316ef23254a9f5a4a55ac301df8386c8b1d846674"};
const one=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Validate ownership and bounded parameter/result positions independently of public spelling.
 *
 * @param ir - Actual compiled package API, not just the review.
 */
export function languageFinContract(ir)
{
	const decl=n=>one(ir.declarations.filter(d=>d.source.declaration==="ReviewedCallbacks."+n));
	const ty=id=>one(ir.types.filter(t=>t.id===id));
	const checked=(site,ownership,lifetime,parameters,result)=>{
		assert.equal(site.ownership,ownership);assert.equal(site.lifetime.scope,lifetime);assert.equal(site.type.kind,"named");
		const cb=ty(site.type.id);assert.deepEqual([cb.kind,cb.representation,cb.callable.resultMode],["callback","identity","value"]);
		assert.deepEqual(cb.source.extensions["lean-lang.org/refinements"],{parameters,result});return cb.id;
	};
	const fin=n=>({kind: "fin",bound: String(n)});
	const scaler=checked(decl("scaler").result,"lease","explicit",[fin(10)],null),counter=checked(decl("counter").result,"lease","explicit",[null],fin(10));
	const visit=checked(decl("visit").parameters[0],"borrow","call",[fin(5)],null);
	const tile=ty("lean:ReviewedCallbacks.Tile");assert.deepEqual(tile.fields.map(f=>f.name),["digit","count"]);
	assert.deepEqual(tile.source.extensions["lean-lang.org/nominal-refinements"],{kind: "record",fields: [fin(5),null]});
	const tileMaker=ty(decl("tileMaker").result.type.id);assert.deepEqual(tileMaker.callable.result.type,{kind: "named",id: tile.id});
	assert.ok(!ir.declarations.some(d=>d.source.declaration==="ReviewedCallbacks.three"));
	return {scaler,counter,visit,tile: tile.id,bounds: {scaler: 10,counter: 10,visit: 5,tileDigit: 5},positions: ["callback-parameter","callback-result","field"]};
}
