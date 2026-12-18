/** @file Rewind time. */
import PackagePage from "../demos/PackagePage";
const spec = {
	id: "ring"
	, module: "Ring"
	, title: "Rewind time"
	, algorithm: "Ring buffer"
	, heading: "Rewind time."
	, em: "Change the future."
	, summary:
		"Launch a ball, pause the simulation and scrub back through its recorded states. Edit a past frame to start a different timeline."
	, names: ["capacity", "newest", "previous", "resized", "exported_push"]
	, description:
		"The buffer retains the newest frame and shifts older frames by one age until capacity. Resizing keeps the selected suffix. Physics and rendering run in JavaScript."
	, work: "64 writes into 24 slots"
};
/** Render the interactive workbench on its canonical route. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
