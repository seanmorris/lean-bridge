/** @file Independent 32-bit score and winner calculation. */
/**
 * Scramble a key using unsigned arithmetic.
 *
 * @param x Input value.
 */
export function mix(x)
{
	x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
	x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
	return (x ^ (x >>> 16)) >>> 0;
}
/**
 * Choose the largest independent score for each key.
 *
 * @param keys File identifiers.
 * @param drives Available drive identifiers.
 */
export function winners(keys, drives)
{
	const salts = drives.map((d) => mix(d + 0x9e3779b9));
	return keys.map((k) => {
		let best = -1
			,id = -1;
		for(let j = 0; j < drives.length; j++)
{
			const s = mix(k ^ salts[j]);
			if(s > best || (s === best && drives[j] > id))
{
				best = s;
				id = drives[j];
}
}
		return id;
	});
}
