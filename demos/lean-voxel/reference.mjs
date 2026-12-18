/** @file Floating-point DDA with a tie tolerance for short UInt8 segments. */
/**
 * Visit each crossed cell with simultaneous boundary handling.
 *
 * @param points Endpoints in XYZ order.
 */
export function ray(...points)
{
	const cell = points.slice(0, 3)
		,d = cell.map((v, i) => points[i + 3] - v);
	const stride = d.map((x) => 1 / Math.abs(x))
		,next = stride.map((x) => x / 2);
	const result = [];
	while(true)
	{
		result.push(pack(cell));
		const time = Math.min(...next);
		if(time >= 1) return result;
		for(let i = 0; i < 3; i++)
			if(next[i] - time < 1e-9)
			{
				cell[i] += Math.sign(d[i]);
				next[i] += stride[i];
			}
	}
}
/**
 * Encode coordinates as three low-order bytes.
 *
 * @param point Three Cartesian coordinates.
 */
export const pack = (point) => point[0] + 256 * point[1] + 65536 * point[2];
/**
 * Decode a cell identifier into Cartesian coordinates.
 *
 * @param id Packed voxel identifier.
 */
export const unpack = (id) => [id & 255, (id >> 8) & 255, id >> 16];
