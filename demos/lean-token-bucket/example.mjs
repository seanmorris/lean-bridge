/** @file Exercise the installed token-bucket package. */
import { create, request, snapshot } from "@lean-gallery/token-bucket";

const initial = create(5, 1, 0);
try
{
	const next = request(initial, 0, 2);
	try
	{
		const bytes = snapshot(next);
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
		console.log(view.getUint32(0, true), view.getUint32(4, true));
	} finally
	{
		next.dispose();
	}
} finally
{
	initial.dispose();
}
