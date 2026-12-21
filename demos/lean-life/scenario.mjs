/** @file Starting patterns, independent of the simulation. */
export const width = 40, height = 24;
const pulsar = [
	"..###...###..", ".............", "#....#.#....#", "#....#.#....#"
	, "#....#.#....#", "..###...###..", "............."
	, "..###...###..", "#....#.#....#", "#....#.#....#", "#....#.#....#"
	, ".............", "..###...###.."
];
const gun = [
	"........................#"
	, "......................#.#"
	, "............##......##............##"
	, "...........#...#....##............##"
	, "##........#.....#...##"
	, "##........#...#.##....#.#"
	, "..........#.....#.......#"
	, "...........#...#"
	, "............##"
];

export const patterns = {
	pulsars: ["Twin pulsars", "Both shapes repeat every three steps. They start one step apart."]
	, gun: ["Glider gun", "A new glider heads southeast every 30 steps."]
	, glider: ["Glider", "Each four steps move the glider down one row and right one column."]
	, blinker: ["Blinker", "Three cells alternate between a horizontal line and a vertical line."]
	, block: ["Block", "Each live cell has three neighbors, so the square stays still."]
	, random: ["Random", "Start with roughly one in four cells alive."]
};

/**
 * Build a fresh board, using the installed step for the second pulsar’s phase.
 *
 * @param name Pattern key.
 * @param step Compiled step function.
 */
export function seed(name, step)
{
	let cells = new Uint8Array(width * height);
	const stamp = (rows, x, y) => rows.forEach((row, j) => {
		for(let i = 0; i < row.length; i++) if(row[i] === "#") cells[(y + j) * width + x + i] = 1;
	});
	switch(name)
	{
		case "pulsars":
			stamp(pulsar, 23, 5);
			cells = step(width, height, cells);
			stamp(pulsar, 4, 5);
			break;
		case "gun": stamp(gun, 2, 3); break;
		case "glider": stamp([".#.", "..#", "###"], 11, 6); break;
		case "blinker": stamp(["###"], 18, 11); break;
		case "block": stamp(["##", "##"], 19, 11); break;
		case "random": cells = cells.map(() => Number(Math.random() < .25)); break;
		case "blank": break;
		default: throw Error("Unknown Life pattern");
	}
	return cells;
}
