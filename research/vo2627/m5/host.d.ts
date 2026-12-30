export type Lookup<T> = { readonly found: false } | { readonly found: true; readonly value: T };
export type Pairs<T> = ReadonlyArray<readonly [string, T]>;
export interface Dictionary<T> {
  readonly entries: Pairs<T>;
  readonly object: Readonly<Partial<Record<string, T>>>;
  lookup(key: string): Lookup<T>;
}
export type DictionaryTree =
  | { readonly kind: "leaf"; readonly n: bigint }
  | { readonly kind: "branch"; readonly children: Dictionary<DictionaryTree> };
export declare function dictionary<T>(pairs: Pairs<T>): Dictionary<T>;
export declare function fromObject<T>(object: Readonly<Record<string, T>>): Dictionary<T>;
export declare function hashTrees(value: TreeEntries): Dictionary<Tree>;
export declare function entryTrees(value: TreeEntries): Dictionary<Tree>;
export declare function nestedTrees(value: NestedTree): DictionaryTree;
/** Negative fixtures, always rejected on output. */
export declare function badEntries(value: TreeEntries): never;
export declare function badNested(value: NestedTree): never;
