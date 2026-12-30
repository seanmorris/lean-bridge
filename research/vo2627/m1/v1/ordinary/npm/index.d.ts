// Generated from Binding IR SHA-256 ad16ae961baec21188c17bd0d08cc9658579221dcba04f5e688549d3e6a7363e.
/**
 * Checked Lean OnboardingSmall.BoxPair.
 */
export interface BoxPair {
  readonly first: NatBox;
  readonly second: TextBox;
}

/**
 * Checked Lean OnboardingSmall.Boxes.
 */
export type Boxes = ReadonlyArray<NatBox>;

/**
 * Checked Lean OnboardingSmall.Marker.
 */
export interface Marker {
  readonly id: bigint;
}

/**
 * Checked Lean OnboardingSmall.MarkerTag.
 */
export interface MarkerTag {
  readonly label: string;
}

/**
 * Checked Lean OnboardingSmall.MaybeBox.
 */
export interface MaybeBox {
  readonly value: Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: bigint }>;
  readonly count: bigint;
}

/**
 * Checked Lean OnboardingSmall.NatBox.
 */
export interface NatBox {
  readonly value: bigint;
  readonly count: bigint;
}

/**
 * Checked Lean OnboardingSmall.NatBoxAgain.
 */
export interface NatBoxAgain {
  readonly value: bigint;
  readonly count: bigint;
}

/**
 * Checked Lean OnboardingSmall.TaggedNat.
 */
export interface TaggedNat {
  readonly tag: string;
  readonly payload: bigint;
}

/**
 * Checked Lean OnboardingSmall.TextBox.
 */
export interface TextBox {
  readonly value: string;
  readonly count: bigint;
}

/**
 * Checked Lean OnboardingSmall.WordPair.
 */
export interface WordPair {
  readonly first: string;
  readonly second: bigint;
}

/**
 * Call OnboardingSmall.again.
 *
 * Lean: OnboardingSmall.again (OnboardingSmall.lean:42). [Source metadata](./metadata/binding-ir.json)
 * @param value {@link NatBoxAgain}.
 * @returns {@link NatBoxAgain}.
 * @throws If an argument fails a boundary check.
 */
export declare function again(value: NatBoxAgain): NatBoxAgain;

/**
 * Call OnboardingSmall.bump.
 *
 * Lean: OnboardingSmall.bump (OnboardingSmall.lean:40). [Source metadata](./metadata/binding-ir.json)
 * @param value {@link NatBox}.
 * @returns {@link NatBox}.
 * @throws If an argument fails a boundary check.
 */
export declare function bump(value: NatBox): NatBox;

/**
 * Call OnboardingSmall.firstBoxes.
 *
 * Lean: OnboardingSmall.firstBoxes (OnboardingSmall.lean:45). [Source metadata](./metadata/binding-ir.json)
 * @param count Nonnegative integer.
 * @returns option of {@link Boxes}.
 * @throws If an argument fails a boundary check.
 */
export declare function firstBoxes(count: bigint): Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Boxes }>;

/**
 * Call OnboardingSmall.orZero.
 *
 * Lean: OnboardingSmall.orZero (OnboardingSmall.lean:43). [Source metadata](./metadata/binding-ir.json)
 * @param value {@link MaybeBox}.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare function orZero(value: MaybeBox): bigint;

/**
 * Call OnboardingSmall.relabel.
 *
 * Lean: OnboardingSmall.relabel (OnboardingSmall.lean:48). [Source metadata](./metadata/binding-ir.json)
 * @param value {@link MarkerTag}.
 * @returns {@link MarkerTag}.
 * @throws If an argument fails a boundary check.
 */
export declare function relabel(value: MarkerTag): MarkerTag;

/**
 * Call OnboardingSmall.retag.
 *
 * Lean: OnboardingSmall.retag (OnboardingSmall.lean:47). [Source metadata](./metadata/binding-ir.json)
 * @param value {@link TaggedNat}.
 * @returns {@link TaggedNat}.
 * @throws If an argument fails a boundary check.
 */
export declare function retag(value: TaggedNat): TaggedNat;

/**
 * Call OnboardingSmall.shout.
 *
 * Lean: OnboardingSmall.shout (OnboardingSmall.lean:41). [Source metadata](./metadata/binding-ir.json)
 * @param value {@link TextBox}.
 * @returns {@link TextBox}.
 * @throws If an argument fails a boundary check.
 */
export declare function shout(value: TextBox): TextBox;

/**
 * Call OnboardingSmall.swapNamed.
 *
 * Lean: OnboardingSmall.swapNamed (OnboardingSmall.lean:39). [Source metadata](./metadata/binding-ir.json)
 * @param value {@link WordPair}.
 * @returns {@link WordPair}.
 * @throws If an argument fails a boundary check.
 */
export declare function swapNamed(value: WordPair): WordPair;

/**
 * Call OnboardingSmall.total.
 *
 * Lean: OnboardingSmall.total (OnboardingSmall.lean:44). [Source metadata](./metadata/binding-ir.json)
 * @param values {@link Boxes}.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare function total(values: Boxes): bigint;

/**
 * Call OnboardingSmall.unpair.
 *
 * Lean: OnboardingSmall.unpair (OnboardingSmall.lean:46). [Source metadata](./metadata/binding-ir.json)
 * @param value {@link BoxPair}.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare function unpair(value: BoxPair): bigint;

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
