/** @file Airport gates. */
import PackagePage from "../demos/PackagePage";
const spec = {
	id: "matching"
	, module: "Matching"
	, title: "Airport gates"
	, algorithm: "Hopcroft–Karp matching"
	, summary:
		"Park the aircraft at compatible gates. Large jets need wide stands; international flights need customs. Compare the first-free-gate rule with the largest assignment Lean finds."
	, names: ["cover_bound", "checked_optimal", "exported_optimal"]
	, description:
		"Successful results contain compatible, disjoint pairs and a vertex cover of equal size. Every possible matching fits within that bound."
	, work: "a 12 by 12 compatibility graph"
};
/** Render the interactive workbench on its canonical route. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
