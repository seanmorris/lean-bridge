declare const leanResource: unique symbol;

export interface LeanLease {
  readonly disposed: boolean;
  dispose(): boolean;
  retain(): LeanValue<this>;
  equals(other: unknown): boolean;
}

declare const leanValue: unique symbol;

export interface LeanValue<T> {
  readonly [leanValue]: T;
  readonly disposed: boolean;
  get(): T;
  dispose(): boolean;
  share(): LeanValue<T>;
  retain(): LeanValue<T>;
}

/** Independent owned aggregate contract. */
export interface Callback04b7f16629c5ecb96eda {
  (arg0: boolean, arg1: Tree): TreeInput;
}

export interface Callback04b7f16629c5ecb96edaLease extends LeanLease {
  (arg0: boolean, arg1: (TreeInput | LeanValue<Tree>)): LeanValue<Tree>;
}

/** Independent owned aggregate contract. */
export interface Callback1c7ca1b5fa50cc510968 {
  (arg0: boolean, arg1: Bundle): BundleInput;
}

export interface Callback1c7ca1b5fa50cc510968Lease extends LeanLease {
  (arg0: boolean, arg1: (BundleInput | LeanValue<Bundle>)): LeanValue<Bundle>;
}

/** Independent owned aggregate contract. */
export interface Callback8888ca73758942c958fd {
  (arg0: Bundle): BundleInput;
}

export interface Callback8888ca73758942c958fdLease extends LeanLease {
  (arg0: (BundleInput | LeanValue<Bundle>)): LeanValue<Bundle>;
}

/** Independent owned aggregate contract. */
export interface Callbackc7bd1bab2e5d93772f03 {
  (arg0: Tree): TreeInput;
}

export interface Callbackc7bd1bab2e5d93772f03Lease extends LeanLease {
  (arg0: (TreeInput | LeanValue<Tree>)): LeanValue<Tree>;
}

/** Independent owned aggregate contract. */
export interface BundleInput {
  readonly "primary": Ticket;
  readonly "spare": (Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>);
  readonly "peers": ReadonlyArray<Ticket>;
  readonly "history": ReadonlyArray<Ticket>;
  readonly "payload": PayloadInput;
}

export interface Bundle {
  readonly "primary": Ticket;
  readonly "spare": (Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>);
  readonly "peers": ReadonlyArray<Ticket>;
  readonly "history": ReadonlyArray<Ticket>;
  readonly "payload": Payload;
}

/** Independent owned aggregate contract. */
export type BundleAliasInput = BundleInput;

export type BundleAlias = Bundle;

/** Independent owned aggregate contract. */
export type ChoiceInput = Readonly<{ kind: "empty";  }> | Readonly<{ kind: "one"; readonly "ticket": Ticket; }> | Readonly<{ kind: "pair"; readonly "first": Ticket; readonly "second": Ticket; }> | Readonly<{ kind: "many"; readonly "tickets": ReadonlyArray<Ticket>; }>;

export type Choice = Readonly<{ kind: "empty";  }> | Readonly<{ kind: "one"; readonly "ticket": Ticket; }> | Readonly<{ kind: "pair"; readonly "first": Ticket; readonly "second": Ticket; }> | Readonly<{ kind: "many"; readonly "tickets": ReadonlyArray<Ticket>; }>;

/** Independent owned aggregate contract. */
export interface PayloadInput {
  readonly "count": bigint;
  readonly "bytes": Uint8Array;
}

export interface Payload {
  readonly "count": bigint;
  readonly "bytes": Uint8Array;
}

/** Independent owned aggregate contract. */
export interface Ticket extends LeanLease {
  readonly [leanResource]: "lean:Owned.Ticket";
}

/** Independent owned aggregate contract. */
export type TicketRowInput = ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;

export type TicketRow = ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;

/** Independent owned aggregate contract. */
export type TreeInput = Readonly<{ kind: "leaf"; readonly "ticket": Ticket; }> | Readonly<{ kind: "branch"; readonly "children": ReadonlyArray<TreeInput>; }>;

export type Tree = Readonly<{ kind: "leaf"; readonly "ticket": Ticket; }> | Readonly<{ kind: "branch"; readonly "children": ReadonlyArray<Tree>; }>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.bundle (Owned.lean:37). [Source metadata](./metadata/compiler/binding-ir.json)
 *
 * Related theorems (references only): Owned.primary_bundle
 * @param owner0 {@link Ticket}. Borrowed for the call.
 * @param owner1 option of {@link Ticket}. Borrowed for the call.
 * @param owner2 array of {@link Ticket}. Borrowed for the call.
 * @param owner3 list of {@link Ticket}. Borrowed for the call.
 * @param owner4 {@link PayloadInput}.
 * @returns {@link Bundle}. Borrowed from owner2; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function bundle(owner0: (Ticket | LeanValue<Ticket>), owner1: ((Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>) | LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>), owner2: LeanValue<ReadonlyArray<Ticket>>, owner3: (ReadonlyArray<Ticket> | LeanValue<ReadonlyArray<Ticket>>), owner4: PayloadInput): LeanValue<Bundle>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.callbackRecord (Owned.lean:55). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link BundleInput}. Borrowed for the call.
 * @param owner1 {@link Callback8888ca73758942c958fd}. Borrowed for the call.
 * @returns {@link Bundle}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 * @throws A host callback failed.
 */
export function callbackRecord(owner0: LeanValue<Bundle>, owner1: (Callback8888ca73758942c958fd | LeanValue<Callback8888ca73758942c958fdLease>)): LeanValue<Bundle>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.callbackRecursive (Owned.lean:57). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link TreeInput}. Borrowed for the call.
 * @param owner1 {@link Callbackc7bd1bab2e5d93772f03}. Borrowed for the call.
 * @returns {@link Tree}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 * @throws A host callback failed.
 */
export function callbackRecursive(owner0: LeanValue<Tree>, owner1: (Callbackc7bd1bab2e5d93772f03 | LeanValue<Callbackc7bd1bab2e5d93772f03Lease>)): LeanValue<Tree>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoAlias (Owned.lean:50). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link BundleAliasInput}. Borrowed for the call.
 * @returns {@link BundleAlias}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoAlias(owner0: LeanValue<BundleAlias>): LeanValue<BundleAlias>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoArray (Owned.lean:42). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 array of {@link Ticket}. Borrowed for the call.
 * @returns array of {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoArray(owner0: LeanValue<ReadonlyArray<Ticket>>): LeanValue<ReadonlyArray<Ticket>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoList (Owned.lean:43). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 list of {@link Ticket}. Borrowed for the call.
 * @returns list of {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoList(owner0: LeanValue<ReadonlyArray<Ticket>>): LeanValue<ReadonlyArray<Ticket>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoNested (Owned.lean:53). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 array of list of option of An ok value ({@link BundleInput}) or an error ({@link Ticket}). Borrowed for the call.
 * @returns array of list of option of An ok value ({@link Bundle}) or an error ({@link Ticket}). Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoNested(owner0: LeanValue<ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>>): LeanValue<ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoOption (Owned.lean:44). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 option of {@link Ticket}. Borrowed for the call.
 * @returns option of {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoOption(owner0: LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>): LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoRecord (Owned.lean:48). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link BundleInput}. Borrowed for the call.
 * @returns {@link Bundle}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoRecord(owner0: LeanValue<Bundle>): LeanValue<Bundle>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoRecursive (Owned.lean:52). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link TreeInput}. Borrowed for the call.
 * @returns {@link Tree}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoRecursive(owner0: LeanValue<Tree>): LeanValue<Tree>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoResult (Owned.lean:45). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 An ok value ({@link BundleInput}) or an error ({@link Ticket}). Borrowed for the call.
 * @returns An ok value ({@link Bundle}) or an error ({@link Ticket}). Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoResult(owner0: LeanValue<(Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>)>): LeanValue<(Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>)>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoRow (Owned.lean:51). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link TicketRowInput}. Borrowed for the call.
 * @returns {@link TicketRow}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoRow(owner0: LeanValue<TicketRow>): LeanValue<TicketRow>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoTuple (Owned.lean:46). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 tuple of {@link Ticket}, tuple of option of {@link Ticket}, {@link PayloadInput}. Borrowed for the call.
 * @returns tuple of {@link Ticket}, tuple of option of {@link Ticket}, {@link Payload}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoTuple(owner0: LeanValue<readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]]>): LeanValue<readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]]>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoVariant (Owned.lean:49). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link ChoiceInput}. Borrowed for the call.
 * @returns {@link Choice}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoVariant(owner0: LeanValue<Choice>): LeanValue<Choice>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.label (Owned.lean:35). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Borrowed for the call.
 * @returns string.
 * @throws If an argument fails a boundary check.
 */
export function label(owner0: (Ticket | LeanValue<Ticket>)): string;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.makeRecord (Owned.lean:59). [Source metadata](./metadata/compiler/binding-ir.json)
 *
 * Related theorems (references only): Owned.captured_record, Owned.supplied_record
 * @param owner0 {@link BundleInput}. Borrowed for the call.
 * @returns {@link Callback1c7ca1b5fa50cc510968Lease}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function makeRecord(owner0: LeanValue<Bundle>): LeanValue<Callback1c7ca1b5fa50cc510968Lease>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.makeRecursive (Owned.lean:61). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link TreeInput}. Borrowed for the call.
 * @returns {@link Callback04b7f16629c5ecb96edaLease}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function makeRecursive(owner0: LeanValue<Tree>): LeanValue<Callback04b7f16629c5ecb96edaLease>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.mixedTicket (Owned.lean:84). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Borrowed for the call.
 * @param owner1 {@link Ticket}. Transfers ownership at handoff.
 * @returns {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function mixedTicket(owner0: LeanValue<Ticket>, owner1: LeanValue<Ticket>): LeanValue<Ticket>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.moveArray (Owned.lean:90). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 array of {@link Ticket}. Transfers ownership at handoff.
 * @returns array of {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export function moveArray(owner0: LeanValue<ReadonlyArray<Ticket>>): LeanValue<ReadonlyArray<Ticket>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.moveRecord (Owned.lean:89). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link BundleInput}. Transfers ownership at handoff.
 * @param owner1 {@link Callback8888ca73758942c958fd}. Borrowed for the call.
 * @returns {@link Bundle}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 * @throws A host callback failed.
 */
export function moveRecord(owner0: LeanValue<Bundle>, owner1: (Callback8888ca73758942c958fd | LeanValue<Callback8888ca73758942c958fdLease>)): LeanValue<Bundle>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.newTicket (Owned.lean:33). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 Nonnegative integer.
 * @param owner1 string.
 * @returns {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export function newTicket(owner0: bigint, owner1: string): LeanValue<Ticket>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.payload (Owned.lean:41). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link BundleInput}. Borrowed for the call.
 * @returns {@link Payload}.
 * @throws If an argument fails a boundary check.
 */
export function payload(owner0: (BundleInput | LeanValue<Bundle>)): Payload;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.primary (Owned.lean:40). [Source metadata](./metadata/compiler/binding-ir.json)
 *
 * Related theorems (references only): Owned.primary_bundle
 * @param owner0 {@link BundleInput}. Borrowed for the call.
 * @returns {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function primary(owner0: LeanValue<Bundle>): LeanValue<Ticket>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.retainTicket (Owned.lean:36). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Borrowed for the call.
 * @returns {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function retainTicket(owner0: LeanValue<Ticket>): LeanValue<Ticket>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.serial (Owned.lean:34). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Borrowed for the call.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export function serial(owner0: (Ticket | LeanValue<Ticket>)): bigint;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.transferTicket (Owned.lean:83). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Transfers ownership at handoff.
 * @returns {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export function transferTicket(owner0: LeanValue<Ticket>): LeanValue<Ticket>;

export function copyValue(value: Bundle, selector: Readonly<{ resultOf: "bundle" }>): LeanValue<Bundle>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["bundle", 0 | "owner0"] }>): LeanValue<Ticket>;
export function copyValue(value: (Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), selector: Readonly<{ parameterOf: readonly ["bundle", 1 | "owner1"] }>): LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["bundle", 2 | "owner2"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["bundle", 3 | "owner3"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: Bundle, selector: Readonly<{ resultOf: "callbackRecord" }>): LeanValue<Bundle>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["callbackRecord", 0 | "owner0"] }>): LeanValue<Bundle>;
export function copyValue(value: Callback8888ca73758942c958fdLease, selector: Readonly<{ parameterOf: readonly ["callbackRecord", 1 | "owner1"] }>): LeanValue<Callback8888ca73758942c958fdLease>;
export function copyValue(value: Tree, selector: Readonly<{ resultOf: "callbackRecursive" }>): LeanValue<Tree>;
export function copyValue(value: Tree, selector: Readonly<{ parameterOf: readonly ["callbackRecursive", 0 | "owner0"] }>): LeanValue<Tree>;
export function copyValue(value: Callbackc7bd1bab2e5d93772f03Lease, selector: Readonly<{ parameterOf: readonly ["callbackRecursive", 1 | "owner1"] }>): LeanValue<Callbackc7bd1bab2e5d93772f03Lease>;
export function copyValue(value: BundleAlias, selector: Readonly<{ resultOf: "echoAlias" }>): LeanValue<BundleAlias>;
export function copyValue(value: BundleAlias, selector: Readonly<{ parameterOf: readonly ["echoAlias", 0 | "owner0"] }>): LeanValue<BundleAlias>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ resultOf: "echoArray" }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["echoArray", 0 | "owner0"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ resultOf: "echoList" }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["echoList", 0 | "owner0"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>, selector: Readonly<{ resultOf: "echoNested" }>): LeanValue<ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>>;
export function copyValue(value: ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>, selector: Readonly<{ parameterOf: readonly ["echoNested", 0 | "owner0"] }>): LeanValue<ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>>;
export function copyValue(value: (Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), selector: Readonly<{ resultOf: "echoOption" }>): LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;
export function copyValue(value: (Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), selector: Readonly<{ parameterOf: readonly ["echoOption", 0 | "owner0"] }>): LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;
export function copyValue(value: Bundle, selector: Readonly<{ resultOf: "echoRecord" }>): LeanValue<Bundle>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["echoRecord", 0 | "owner0"] }>): LeanValue<Bundle>;
export function copyValue(value: Tree, selector: Readonly<{ resultOf: "echoRecursive" }>): LeanValue<Tree>;
export function copyValue(value: Tree, selector: Readonly<{ parameterOf: readonly ["echoRecursive", 0 | "owner0"] }>): LeanValue<Tree>;
export function copyValue(value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>), selector: Readonly<{ resultOf: "echoResult" }>): LeanValue<(Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>)>;
export function copyValue(value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>), selector: Readonly<{ parameterOf: readonly ["echoResult", 0 | "owner0"] }>): LeanValue<(Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>)>;
export function copyValue(value: TicketRow, selector: Readonly<{ resultOf: "echoRow" }>): LeanValue<TicketRow>;
export function copyValue(value: TicketRow, selector: Readonly<{ parameterOf: readonly ["echoRow", 0 | "owner0"] }>): LeanValue<TicketRow>;
export function copyValue(value: readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]], selector: Readonly<{ resultOf: "echoTuple" }>): LeanValue<readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]]>;
export function copyValue(value: readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]], selector: Readonly<{ parameterOf: readonly ["echoTuple", 0 | "owner0"] }>): LeanValue<readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]]>;
export function copyValue(value: Choice, selector: Readonly<{ resultOf: "echoVariant" }>): LeanValue<Choice>;
export function copyValue(value: Choice, selector: Readonly<{ parameterOf: readonly ["echoVariant", 0 | "owner0"] }>): LeanValue<Choice>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["label", 0 | "owner0"] }>): LeanValue<Ticket>;
export function copyValue(value: Callback1c7ca1b5fa50cc510968Lease, selector: Readonly<{ resultOf: "makeRecord" }>): LeanValue<Callback1c7ca1b5fa50cc510968Lease>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["makeRecord", 0 | "owner0"] }>): LeanValue<Bundle>;
export function copyValue(value: Callback04b7f16629c5ecb96edaLease, selector: Readonly<{ resultOf: "makeRecursive" }>): LeanValue<Callback04b7f16629c5ecb96edaLease>;
export function copyValue(value: Tree, selector: Readonly<{ parameterOf: readonly ["makeRecursive", 0 | "owner0"] }>): LeanValue<Tree>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "mixedTicket" }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["mixedTicket", 0 | "owner0"] }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["mixedTicket", 1 | "owner1"] }>): LeanValue<Ticket>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ resultOf: "moveArray" }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["moveArray", 0 | "owner0"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: Bundle, selector: Readonly<{ resultOf: "moveRecord" }>): LeanValue<Bundle>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["moveRecord", 0 | "owner0"] }>): LeanValue<Bundle>;
export function copyValue(value: Callback8888ca73758942c958fdLease, selector: Readonly<{ parameterOf: readonly ["moveRecord", 1 | "owner1"] }>): LeanValue<Callback8888ca73758942c958fdLease>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "newTicket" }>): LeanValue<Ticket>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["payload", 0 | "owner0"] }>): LeanValue<Bundle>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "primary" }>): LeanValue<Ticket>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["primary", 0 | "owner0"] }>): LeanValue<Bundle>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "retainTicket" }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["retainTicket", 0 | "owner0"] }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["serial", 0 | "owner0"] }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "transferTicket" }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["transferTicket", 0 | "owner0"] }>): LeanValue<Ticket>;
/** Release this component and invalidate its outstanding leases. */
export function close(): boolean;
/** Supply the typed fallback required by an uninhabited callback result. */
export function withRecovery<Args extends readonly unknown[], Result>(operation: (...args: Args) => Result, recovery: Result): (...args: Args) => Result;

declare const bindings: Readonly<{
  bundle: typeof bundle;
  callbackRecord: typeof callbackRecord;
  callbackRecursive: typeof callbackRecursive;
  echoAlias: typeof echoAlias;
  echoArray: typeof echoArray;
  echoList: typeof echoList;
  echoNested: typeof echoNested;
  echoOption: typeof echoOption;
  echoRecord: typeof echoRecord;
  echoRecursive: typeof echoRecursive;
  echoResult: typeof echoResult;
  echoRow: typeof echoRow;
  echoTuple: typeof echoTuple;
  echoVariant: typeof echoVariant;
  label: typeof label;
  makeRecord: typeof makeRecord;
  makeRecursive: typeof makeRecursive;
  mixedTicket: typeof mixedTicket;
  moveArray: typeof moveArray;
  moveRecord: typeof moveRecord;
  newTicket: typeof newTicket;
  payload: typeof payload;
  primary: typeof primary;
  retainTicket: typeof retainTicket;
  serial: typeof serial;
  transferTicket: typeof transferTicket;
  close: typeof close;
  withRecovery: typeof withRecovery;
  copyValue: typeof copyValue;
}>;
export default bindings;
