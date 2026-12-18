/** @file Amanatides–Woo traversal with the installed package. */
import * as api from "@lean-gallery/voxel";

for(const cell of api.trace(0, 0, 0, 8, 5, 2))
{
	console.log(cell & 255, (cell >> 8) & 255, cell >> 16);
}
