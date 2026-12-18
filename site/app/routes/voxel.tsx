/** @file Laser laboratory. */
import PackagePage from "../demos/PackagePage";
const spec = {
	id: "voxel"
	, module: "Voxel"
	, title: "Laser laboratory"
	, algorithm: "Amanatides–Woo traversal"
	, heading: "Trace the beam."
	, em: "Catch every crossing."
	, summary:
		"Move the endpoints and place obstacles in a voxel grid. A fixed-step sampler can jump straight through a wall. Exact traversal visits each crossed cell."
	, names: ["crossing", "axis", "axis_order", "ordered", "first_obstacle", "exported_crossings"]
	, description:
		"For center-to-center rays, Lean proves the visit times include every axis crossing in order. Stopping at the first solid cell misses no earlier obstacle. Tied axes advance together. Point-only contacts do not count."
	, work: "one ray across a 32³ volume"
};
/** Render the interactive workbench on its canonical route. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
