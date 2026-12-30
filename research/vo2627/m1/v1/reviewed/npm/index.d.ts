// Generated from Binding IR SHA-256 77939dc299a2d41750702a41deacb0167b7229c9398c6fd028176eaabc996478.
/**
 * Independent corpus contract.
 */
export interface BoxPair {
  readonly first: NatBox;
  readonly second: TextBox;
}

/**
 * Independent corpus contract.
 */
export type Boxes = ReadonlyArray<NatBox>;

/**
 * Independent corpus contract.
 */
export interface Marker {
  readonly id: bigint;
}

/**
 * Independent corpus contract.
 */
export interface MarkerTag {
  readonly label: string;
}

/**
 * Independent corpus contract.
 */
export interface MaybeBox {
  readonly value: Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: bigint }>;
  readonly count: bigint;
}

/**
 * Independent corpus contract.
 */
export interface NatBox {
  readonly value: bigint;
  readonly count: bigint;
}

/**
 * Independent corpus contract.
 */
export interface NatBoxAgain {
  readonly value: bigint;
  readonly count: bigint;
}

/**
 * Independent corpus contract.
 */
export interface TaggedNat {
  readonly tag: string;
  readonly payload: bigint;
}

/**
 * Independent corpus contract.
 */
export interface TextBox {
  readonly value: string;
  readonly count: bigint;
}

/**
 * Independent corpus contract.
 */
export interface WordPair {
  readonly first: string;
  readonly second: bigint;
}

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.again (OnboardingSmall.lean:42). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 {@link NatBoxAgain}.
 * @returns {@link NatBoxAgain}.
 * @throws If an argument fails a boundary check.
 */
export declare function again(arg0: NatBoxAgain): NatBoxAgain;

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.bump (OnboardingSmall.lean:40). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 {@link NatBox}.
 * @returns {@link NatBox}.
 * @throws If an argument fails a boundary check.
 */
export declare function bump(arg0: NatBox): NatBox;

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.firstBoxes (OnboardingSmall.lean:45). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 Nonnegative integer.
 * @returns option of {@link Boxes}.
 * @throws If an argument fails a boundary check.
 */
export declare function firstBoxes(arg0: bigint): Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Boxes }>;

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.orZero (OnboardingSmall.lean:43). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 {@link MaybeBox}.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare function orZero(arg0: MaybeBox): bigint;

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.relabel (OnboardingSmall.lean:48). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 {@link MarkerTag}.
 * @returns {@link MarkerTag}.
 * @throws If an argument fails a boundary check.
 */
export declare function relabel(arg0: MarkerTag): MarkerTag;

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.retag (OnboardingSmall.lean:47). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 {@link TaggedNat}.
 * @returns {@link TaggedNat}.
 * @throws If an argument fails a boundary check.
 */
export declare function retag(arg0: TaggedNat): TaggedNat;

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.shout (OnboardingSmall.lean:41). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 {@link TextBox}.
 * @returns {@link TextBox}.
 * @throws If an argument fails a boundary check.
 */
export declare function shout(arg0: TextBox): TextBox;

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.swapNamed (OnboardingSmall.lean:39). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 {@link WordPair}.
 * @returns {@link WordPair}.
 * @throws If an argument fails a boundary check.
 */
export declare function swapNamed(arg0: WordPair): WordPair;

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.total (OnboardingSmall.lean:44). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 {@link Boxes}.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare function total(arg0: Boxes): bigint;

/**
 * Independent corpus contract.
 *
 * Lean: OnboardingSmall.unpair (OnboardingSmall.lean:46). [Source metadata](./metadata/binding-ir.json)
 * @param arg0 {@link BoxPair}.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare function unpair(arg0: BoxPair): bigint;

declare const bindings: Readonly<{
  readonly again: typeof again;
  readonly bump: typeof bump;
  readonly firstBoxes: typeof firstBoxes;
  readonly orZero: typeof orZero;
  readonly relabel: typeof relabel;
  readonly retag: typeof retag;
  readonly shout: typeof shout;
  readonly swapNamed: typeof swapNamed;
  readonly total: typeof total;
  readonly unpair: typeof unpair;
}>;
export default bindings;
