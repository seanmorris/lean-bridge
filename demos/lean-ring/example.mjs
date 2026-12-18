/** @file Ring buffer with the installed package. */
import * as api from "@lean-gallery/ring";

const initial = api.create(24);
try
{
	const next = api.push(initial.state, "frame 1");
	try
	{
		console.log(api.read(next.state, 0));
	} finally
	{
		next.state.dispose();
	}
} finally
{
	initial.state.dispose();
}
