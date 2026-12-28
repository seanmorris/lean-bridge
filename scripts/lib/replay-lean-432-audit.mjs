/** @file Adapt archived Lean 4.32.2 reference writes for replay, never for live native grants. */
import assert from "node:assert/strict";

/**
 * Classify the exact 4.32.2 reference write as the in-memory swap that
 * implements set in 4.37.1. Only the replay sees this view; preserve the
 * original compiler records for all digest, identity, and source checks.
 *
 * @param audit - Native leaves emitted for a verified Lean 4.32.2 recording.
 */
export const replayLean432Audit=audit=>{
	const copy=structuredClone(audit);
	for(const root of copy.roots)for(const leaf of root.leaves)if(leaf.symbol==="lean_st_ref_set")
	{
		assert.deepEqual(leaf,{module: "Init.System.ST",name: "ST.Prim.Ref.set",symbol: "lean_st_ref_set"});
		leaf.name="ST.Prim.Ref.swap";
		leaf.symbol="lean_st_ref_swap";
	}
	return copy;
};
