/** @file Independent benchmark oracle: scatter a vote from each live cell. */
/**
 * Count incoming votes, then resolve births and survivors.
 *
 * @param w Width.
 * @param h Height.
 * @param cells Binary board in row order.
 */
export function reference(w, h, cells)
{
	const votes = new Uint8Array(cells.length);
	for(let i = 0; i < cells.length; i++)
	{
		if(!cells[i]) continue;
		const x = i % w, y = Math.floor(i / w);
		for(let row = Math.max(0, y - 1); row <= Math.min(y + 1, h - 1); row++)
			for(let col = Math.max(0, x - 1); col <= Math.min(x + 1, w - 1); col++)
				if(row * w + col !== i) votes[row * w + col]++;
	}
	return votes.map((n, i) => Number(n === 3 || (n === 2 && cells[i])));
}
