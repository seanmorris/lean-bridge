/** @file A cheaper path through vertex 1, using the installed package. */
import { prepare, query } from "@lean-gallery/dijkstra";

const result = prepare([0, 2, 3, 3], [1, 2, 2], [1, 5, 2]);
if(result.tag !== "some") throw Error("Invalid graph");
try
{
	console.log(query(result.value, 0, 2));
} finally
{
	result.value.dispose();
}
