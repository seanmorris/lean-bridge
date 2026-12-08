import type * as Owned from "owned-aggregates";
export function exercise(alternate: boolean, echo?: typeof Owned.echoRecord): {
    zero: string; wide: string; rejected: string[]; recovery: string; after: number;
};
