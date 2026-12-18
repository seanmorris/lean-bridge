export declare class Meter {
	constructor(level: number);
	level: number;
	calls: number;
	raise: (() => never) | null;
	read(): number;
	identity(): this;
}
export declare function observe(call: (value: Meter) => Meter): {
	levels: number[];
	order: string[];
	calls: number[];
};
