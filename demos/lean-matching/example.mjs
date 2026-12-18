/** @file Hopcroft–Karp matching with the installed package. */
import * as api from "@lean-gallery/matching";

const graph = api.graph([{ left: 0, right: 1 }]);
try
{
	console.log(api.solve({ graph, initial: [] }));
} finally
{
	graph.dispose();
}
