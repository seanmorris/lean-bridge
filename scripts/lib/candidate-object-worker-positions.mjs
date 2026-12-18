/** @file Count only directly exercised positions for the Python and Rust nominal worker tests. */
import assert from "node:assert/strict";
/**
 * Exclude IO (already qualified), synchronous iterators, and object-valued record fields.
 *
 * @param host - An independently verified language, never a client's transitive dependency.
 */
export function objectWorkerPositions(host)
{
	assert.ok(["python","rust"].includes(host));
	return ["ordinary-source","reviewed-ir"].flatMap(path=>[
		...["parameter","result","callback-parameter","callback-result"].map(pos=>[host,"host-object",path,pos].join("/"))
		, ...["eio","declared-error","task","async-iterator","cancellation"].map(shape=>[host,shape,path,"signature"].join("/"))
	]);
}
