/** @file Check another solver's assignment against the original graph. */
import * as api from "@lean-gallery/matching";

const options = [{ left: 0, right: 1 }, { left: 1, right: 1 }];
const graph = api.graph(options);
try
{
	// Both flights need gate 1. That single gate covers every option.
	const proposal = { pairs: [options[0]], left: [], right: [1] };
	const result = api.check({ ...proposal, graph });
	if("error" in result) throw Error(result.error);
	console.log(result.ok);
	const rejected = api.check({ ...proposal, pairs: options, graph });
	if(!("error" in rejected)) throw Error("Accepted a double booking");
	// Discard the bad answer. Never use it to seed the fallback.
	const fallback = api.solve({ graph, initial: [] });
	if("error" in fallback) throw Error(fallback.error);
	console.log(rejected.error, fallback.ok.pairs);
} finally
{
	graph.dispose();
}
