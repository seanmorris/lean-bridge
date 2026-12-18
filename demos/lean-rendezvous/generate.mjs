/** @file Deterministic, inspectable PNG collection and preview atlas. */
import { deflateSync, crc32 } from "node:zlib";
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const word = (n) => {
	const b = Buffer.alloc(4);
	b.writeUInt32BE(n);
	return b;
};
const chunk = (tag, data) => {
	const payload = Buffer.concat([Buffer.from(tag), data]);
	return Buffer.concat([word(data.length), payload, word(crc32(payload))]);
};
/**
 * Encode a square RGB raster with unfiltered rows.
 *
 * @param n Side length.
 * @param pixels RGB scan lines.
 */
function png(n, pixels)
{
	return Buffer.concat([
		Buffer.from("89504e470d0a1a0a", "hex")
		, chunk("IHDR", Buffer.concat([word(n), word(n), Buffer.from([8, 2, 0, 0, 0])]))
		, chunk("IDAT", deflateSync(pixels))
		, chunk("IEND", Buffer.alloc(0))
	]);
}
const atlas = Buffer.alloc(3073 * 1024);
const images = [];
for(let i = 0; i < 1024; i++)
{
	const bytes = Buffer.alloc(97 * 32);
	const bits = createHash("sha256").update(word(i)).digest();
	const sky = [68 + (bits[0] % 130), 72 + (bits[1] % 85), 115 + (bits[2] % 120)];
	for(let y = 0; y < 32; y++)
	{
		for(let x = 0; x < 32; x++)
		{
			const sun = (x - 5 - (bits[3] % 22)) ** 2 + (y - 5 - (bits[4] % 10)) ** 2 < 18;
			let rgb = sun ? [255, 240, 175] : sky.map((v) => Math.min(255, v + y * 3));
			for(let j = 0; j < 3; j++)
			{
				const ridge
					= 12 + j * 6 + Math.floor(4 * Math.sin((x + bits[6 + j]) * 0.23) + (bits[10 + (x >> 1)] % 3));
				if(y >= ridge) rgb = sky.map((v) => Math.round(v * (0.72 - j * 0.22)));
			}
			bytes.set(rgb, 97 * y + 1 + 3 * x);
		}
		bytes.copy(atlas, 3073 * ((i >> 5) * 32 + y) + 1 + (i % 32) * 96, 97 * y + 1, 97 * (y + 1));
	}
	images.push(png(32, bytes));
}
const files = [png(1024, atlas), ...images];
writeFileSync(
	new URL("images.bin", import.meta.url),
	Buffer.concat([...files.map((f) => word(f.length)), ...files]),
);
