/** @file Conway’s Game of Life, backed by the installed Lean package. */
import PackagePage from "../demos/PackagePage";
import "./life.css";

const spec = {
	id: "life"
	, module: "Life"
	, title: "Conway’s Game of Life"
	, algorithm: "Conway’s Game of Life"
	, summary: "Draw a pattern, inspect a cell’s eight neighbors, and step forward to see which cells are born, survive, or die."
	, names: ["birth", "survival", "outside", "block_stable", "blinker_cycles", "exported_step"]
	, description: "Every successful step preserves the board size and applies Conway’s rule simultaneously to all cells. Cells beyond the edges count as dead."
	, work: "one generation on the same 40 × 24 board"
};

/** Render the shared proof viewer, benchmark, and package walkthrough. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
