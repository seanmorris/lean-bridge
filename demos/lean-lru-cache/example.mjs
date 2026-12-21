/** @file Exercise the installed lru-cache package. */
import { create, insert, snapshot } from "@lean-gallery/lru-cache";

const initial = create(2);
try
{
	const next = insert(initial, 7, 42);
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
