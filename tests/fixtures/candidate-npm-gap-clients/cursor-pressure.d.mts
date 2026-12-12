export declare class Meter {
	constructor(level: number);
	level: number;
	read(): number;
	identity(): this;
}
type PublicCursor = AsyncIterableIterator<Meter> & {return(value?: unknown): Promise<IteratorResult<Meter>>};
export declare function observe(alternate: boolean, open: (value: Meter) => PublicCursor): Promise<unknown>;
export declare function finish(api: {dispose(): Promise<void>}): Promise<void>;
