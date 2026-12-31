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

/** Checked Lean callback. */
export interface Callback04b7f16629c5ecb96eda {
  (arg0: boolean, arg1: Tree): TreeInput;
}

export interface Callback04b7f16629c5ecb96edaLease extends LeanLease {
  (arg0: boolean, arg1: (TreeInput | LeanValue<Tree>)): LeanValue<Tree>;
}

/** Checked Lean callback. */
export interface Callback1c7ca1b5fa50cc510968 {
  (arg0: boolean, arg1: Bundle): BundleInput;
}

export interface Callback1c7ca1b5fa50cc510968Lease extends LeanLease {
  (arg0: boolean, arg1: (BundleInput | LeanValue<Bundle>)): LeanValue<Bundle>;
}

/** Checked Lean callback. */
export interface Callback8888ca73758942c958fd {
  (arg0: Bundle): BundleInput;
}

export interface Callback8888ca73758942c958fdLease extends LeanLease {
  (arg0: (BundleInput | LeanValue<Bundle>)): LeanValue<Bundle>;
}

/** Checked Lean callback. */
export interface Callbackc7bd1bab2e5d93772f03 {
  (arg0: Tree): TreeInput;
}

export interface Callbackc7bd1bab2e5d93772f03Lease extends LeanLease {
  (arg0: (TreeInput | LeanValue<Tree>)): LeanValue<Tree>;
}

/** Checked Lean Owned.Bundle. */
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

/** Checked Lean Owned.BundleAlias. */
export type BundleAliasInput = BundleInput;

export type BundleAlias = Bundle;

/** Checked Lean Owned.Choice. */
export type ChoiceInput = Readonly<{ kind: "empty";  }> | Readonly<{ kind: "one"; readonly "ticket": Ticket; }> | Readonly<{ kind: "pair"; readonly "first": Ticket; readonly "second": Ticket; }> | Readonly<{ kind: "many"; readonly "tickets": ReadonlyArray<Ticket>; }>;

export type Choice = Readonly<{ kind: "empty";  }> | Readonly<{ kind: "one"; readonly "ticket": Ticket; }> | Readonly<{ kind: "pair"; readonly "first": Ticket; readonly "second": Ticket; }> | Readonly<{ kind: "many"; readonly "tickets": ReadonlyArray<Ticket>; }>;

/** Checked Lean Owned.Payload. */
export interface PayloadInput {
  readonly "count": bigint;
  readonly "bytes": Uint8Array;
}

export interface Payload {
  readonly "count": bigint;
  readonly "bytes": Uint8Array;
}

/** Checked Lean Owned.Ticket. */
export interface Ticket extends LeanLease {
  readonly [leanResource]: "lean:Owned.Ticket";
}

/** Checked Lean Owned.TicketRow. */
export type TicketRowInput = ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;

export type TicketRow = ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;

/** Checked Lean Owned.Tree. */
export type TreeInput = Readonly<{ kind: "leaf"; readonly "ticket": Ticket; }> | Readonly<{ kind: "branch"; readonly "children": ReadonlyArray<TreeInput>; }>;

export type Tree = Readonly<{ kind: "leaf"; readonly "ticket": Ticket; }> | Readonly<{ kind: "branch"; readonly "children": ReadonlyArray<Tree>; }>;

/**
 * Call Owned.bundle.
 *
 * Lean: Owned.bundle (Owned.lean:37). [Source metadata](./metadata/compiler/binding-ir.json)
 *
 * Related theorems (references only): Owned.primary_bundle
 * @param primary {@link Ticket}. Borrowed for the call.
 * @param spare option of {@link Ticket}. Borrowed for the call.
 * @param peers array of {@link Ticket}. Borrowed for the call.
 * @param history list of {@link Ticket}. Borrowed for the call.
 * @param payload {@link PayloadInput}.
 * @returns {@link Bundle}. Borrowed from peers; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function bundle(primary: (Ticket | LeanValue<Ticket>), spare: ((Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>) | LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>), peers: LeanValue<ReadonlyArray<Ticket>>, history: (ReadonlyArray<Ticket> | LeanValue<ReadonlyArray<Ticket>>), payload: PayloadInput): LeanValue<Bundle>;

/**
 * Call Owned.callbackRecord.
 *
 * Lean: Owned.callbackRecord (Owned.lean:55). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link BundleInput}. Borrowed for the call.
 * @param callback {@link Callback8888ca73758942c958fd}. Borrowed for the call.
 * @returns {@link Bundle}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 * @throws A host callback failed.
 */
export function callbackRecord(value: LeanValue<Bundle>, callback: (Callback8888ca73758942c958fd | LeanValue<Callback8888ca73758942c958fdLease>)): LeanValue<Bundle>;

/**
 * Call Owned.callbackRecursive.
 *
 * Lean: Owned.callbackRecursive (Owned.lean:57). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link TreeInput}. Borrowed for the call.
 * @param callback {@link Callbackc7bd1bab2e5d93772f03}. Borrowed for the call.
 * @returns {@link Tree}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 * @throws A host callback failed.
 */
export function callbackRecursive(value: LeanValue<Tree>, callback: (Callbackc7bd1bab2e5d93772f03 | LeanValue<Callbackc7bd1bab2e5d93772f03Lease>)): LeanValue<Tree>;

/**
 * Call Owned.echoAlias.
 *
 * Lean: Owned.echoAlias (Owned.lean:50). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link BundleAliasInput}. Borrowed for the call.
 * @returns {@link BundleAlias}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoAlias(value: LeanValue<BundleAlias>): LeanValue<BundleAlias>;

/**
 * Call Owned.echoArray.
 *
 * Lean: Owned.echoArray (Owned.lean:42). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value array of {@link Ticket}. Borrowed for the call.
 * @returns array of {@link Ticket}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoArray(value: LeanValue<ReadonlyArray<Ticket>>): LeanValue<ReadonlyArray<Ticket>>;

/**
 * Call Owned.echoList.
 *
 * Lean: Owned.echoList (Owned.lean:43). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value list of {@link Ticket}. Borrowed for the call.
 * @returns list of {@link Ticket}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoList(value: LeanValue<ReadonlyArray<Ticket>>): LeanValue<ReadonlyArray<Ticket>>;

/**
 * Call Owned.echoNested.
 *
 * Lean: Owned.echoNested (Owned.lean:53). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value array of list of option of An ok value ({@link BundleInput}) or an error ({@link Ticket}). Borrowed for the call.
 * @returns array of list of option of An ok value ({@link Bundle}) or an error ({@link Ticket}). Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoNested(value: LeanValue<ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>>): LeanValue<ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>>;

/**
 * Call Owned.echoOption.
 *
 * Lean: Owned.echoOption (Owned.lean:44). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value option of {@link Ticket}. Borrowed for the call.
 * @returns option of {@link Ticket}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoOption(value: LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>): LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;

/**
 * Call Owned.echoRecord.
 *
 * Lean: Owned.echoRecord (Owned.lean:48). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link BundleInput}. Borrowed for the call.
 * @returns {@link Bundle}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoRecord(value: LeanValue<Bundle>): LeanValue<Bundle>;

/**
 * Call Owned.echoRecursive.
 *
 * Lean: Owned.echoRecursive (Owned.lean:52). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link TreeInput}. Borrowed for the call.
 * @returns {@link Tree}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoRecursive(value: LeanValue<Tree>): LeanValue<Tree>;

/**
 * Call Owned.echoResult.
 *
 * Lean: Owned.echoResult (Owned.lean:45). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value An ok value ({@link BundleInput}) or an error ({@link Ticket}). Borrowed for the call.
 * @returns An ok value ({@link Bundle}) or an error ({@link Ticket}). Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoResult(value: LeanValue<(Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>)>): LeanValue<(Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>)>;

/**
 * Call Owned.echoRow.
 *
 * Lean: Owned.echoRow (Owned.lean:51). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link TicketRowInput}. Borrowed for the call.
 * @returns {@link TicketRow}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoRow(value: LeanValue<TicketRow>): LeanValue<TicketRow>;

/**
 * Call Owned.echoTuple.
 *
 * Lean: Owned.echoTuple (Owned.lean:46). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value tuple of {@link Ticket}, tuple of option of {@link Ticket}, {@link PayloadInput}. Borrowed for the call.
 * @returns tuple of {@link Ticket}, tuple of option of {@link Ticket}, {@link Payload}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoTuple(value: LeanValue<readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]]>): LeanValue<readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]]>;

/**
 * Call Owned.echoVariant.
 *
 * Lean: Owned.echoVariant (Owned.lean:49). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link ChoiceInput}. Borrowed for the call.
 * @returns {@link Choice}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function echoVariant(value: LeanValue<Choice>): LeanValue<Choice>;

/**
 * Call Owned.label.
 *
 * Lean: Owned.label (Owned.lean:35). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param ticket {@link Ticket}. Borrowed for the call.
 * @returns string.
 * @throws If an argument fails a boundary check.
 */
export function label(ticket: (Ticket | LeanValue<Ticket>)): string;

/**
 * Call Owned.makeRecord.
 *
 * Lean: Owned.makeRecord (Owned.lean:59). [Source metadata](./metadata/compiler/binding-ir.json)
 *
 * Related theorems (references only): Owned.captured_record, Owned.supplied_record
 * @param captured {@link BundleInput}. Borrowed for the call.
 * @returns {@link Callback1c7ca1b5fa50cc510968Lease}. Borrowed from captured; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function makeRecord(captured: LeanValue<Bundle>): LeanValue<Callback1c7ca1b5fa50cc510968Lease>;

/**
 * Call Owned.makeRecursive.
 *
 * Lean: Owned.makeRecursive (Owned.lean:61). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param captured {@link TreeInput}. Borrowed for the call.
 * @returns {@link Callback04b7f16629c5ecb96edaLease}. Borrowed from captured; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function makeRecursive(captured: LeanValue<Tree>): LeanValue<Callback04b7f16629c5ecb96edaLease>;

/**
 * Call Owned.mixedTicket.
 *
 * Lean: Owned.mixedTicket (Owned.lean:84). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner {@link Ticket}. Borrowed for the call.
 * @param consumed {@link Ticket}. Transfers ownership at handoff.
 * @returns {@link Ticket}. Borrowed from owner; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function mixedTicket(owner: LeanValue<Ticket>, consumed: LeanValue<Ticket>): LeanValue<Ticket>;

/**
 * Call Owned.moveArray.
 *
 * Lean: Owned.moveArray (Owned.lean:90). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value array of {@link Ticket}. Transfers ownership at handoff.
 * @returns array of {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export function moveArray(value: LeanValue<ReadonlyArray<Ticket>>): LeanValue<ReadonlyArray<Ticket>>;

/**
 * Call Owned.moveRecord.
 *
 * Lean: Owned.moveRecord (Owned.lean:89). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link BundleInput}. Transfers ownership at handoff.
 * @param callback {@link Callback8888ca73758942c958fd}. Borrowed for the call.
 * @returns {@link Bundle}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 * @throws A host callback failed.
 */
export function moveRecord(value: LeanValue<Bundle>, callback: (Callback8888ca73758942c958fd | LeanValue<Callback8888ca73758942c958fdLease>)): LeanValue<Bundle>;

/**
 * Call Owned.newTicket.
 *
 * Lean: Owned.newTicket (Owned.lean:33). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param serial Nonnegative integer.
 * @param label string.
 * @returns {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export function newTicket(serial: bigint, label: string): LeanValue<Ticket>;

/**
 * Call Owned.payload.
 *
 * Lean: Owned.payload (Owned.lean:41). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link BundleInput}. Borrowed for the call.
 * @returns {@link Payload}.
 * @throws If an argument fails a boundary check.
 */
export function payload(value: (BundleInput | LeanValue<Bundle>)): Payload;

/**
 * Call Owned.primary.
 *
 * Lean: Owned.primary (Owned.lean:40). [Source metadata](./metadata/compiler/binding-ir.json)
 *
 * Related theorems (references only): Owned.primary_bundle
 * @param value {@link BundleInput}. Borrowed for the call.
 * @returns {@link Ticket}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function primary(value: LeanValue<Bundle>): LeanValue<Ticket>;

/**
 * Call Owned.retainTicket.
 *
 * Lean: Owned.retainTicket (Owned.lean:36). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param ticket {@link Ticket}. Borrowed for the call.
 * @returns {@link Ticket}. Borrowed from ticket; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export function retainTicket(ticket: LeanValue<Ticket>): LeanValue<Ticket>;

/**
 * Call Owned.serial.
 *
 * Lean: Owned.serial (Owned.lean:34). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param ticket {@link Ticket}. Borrowed for the call.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export function serial(ticket: (Ticket | LeanValue<Ticket>)): bigint;

/**
 * Call Owned.transferTicket.
 *
 * Lean: Owned.transferTicket (Owned.lean:83). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link Ticket}. Transfers ownership at handoff.
 * @returns {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export function transferTicket(value: LeanValue<Ticket>): LeanValue<Ticket>;

export function copyValue(value: Bundle, selector: Readonly<{ resultOf: "bundle" }>): LeanValue<Bundle>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["bundle", 0 | "arg0" | "primary"] }>): LeanValue<Ticket>;
export function copyValue(value: (Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), selector: Readonly<{ parameterOf: readonly ["bundle", 1 | "arg1" | "spare"] }>): LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["bundle", 2 | "arg2" | "peers"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["bundle", 3 | "arg3" | "history"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: Bundle, selector: Readonly<{ resultOf: "callbackRecord" }>): LeanValue<Bundle>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["callbackRecord", 0 | "arg0" | "value"] }>): LeanValue<Bundle>;
export function copyValue(value: Callback8888ca73758942c958fdLease, selector: Readonly<{ parameterOf: readonly ["callbackRecord", 1 | "arg1" | "callback"] }>): LeanValue<Callback8888ca73758942c958fdLease>;
export function copyValue(value: Tree, selector: Readonly<{ resultOf: "callbackRecursive" }>): LeanValue<Tree>;
export function copyValue(value: Tree, selector: Readonly<{ parameterOf: readonly ["callbackRecursive", 0 | "arg0" | "value"] }>): LeanValue<Tree>;
export function copyValue(value: Callbackc7bd1bab2e5d93772f03Lease, selector: Readonly<{ parameterOf: readonly ["callbackRecursive", 1 | "arg1" | "callback"] }>): LeanValue<Callbackc7bd1bab2e5d93772f03Lease>;
export function copyValue(value: BundleAlias, selector: Readonly<{ resultOf: "echoAlias" }>): LeanValue<BundleAlias>;
export function copyValue(value: BundleAlias, selector: Readonly<{ parameterOf: readonly ["echoAlias", 0 | "arg0" | "value"] }>): LeanValue<BundleAlias>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ resultOf: "echoArray" }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["echoArray", 0 | "arg0" | "value"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ resultOf: "echoList" }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["echoList", 0 | "arg0" | "value"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>, selector: Readonly<{ resultOf: "echoNested" }>): LeanValue<ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>>;
export function copyValue(value: ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>, selector: Readonly<{ parameterOf: readonly ["echoNested", 0 | "arg0" | "value"] }>): LeanValue<ReadonlyArray<ReadonlyArray<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>) }>)>>>;
export function copyValue(value: (Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), selector: Readonly<{ resultOf: "echoOption" }>): LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;
export function copyValue(value: (Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), selector: Readonly<{ parameterOf: readonly ["echoOption", 0 | "arg0" | "value"] }>): LeanValue<(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>)>;
export function copyValue(value: Bundle, selector: Readonly<{ resultOf: "echoRecord" }>): LeanValue<Bundle>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["echoRecord", 0 | "arg0" | "value"] }>): LeanValue<Bundle>;
export function copyValue(value: Tree, selector: Readonly<{ resultOf: "echoRecursive" }>): LeanValue<Tree>;
export function copyValue(value: Tree, selector: Readonly<{ parameterOf: readonly ["echoRecursive", 0 | "arg0" | "value"] }>): LeanValue<Tree>;
export function copyValue(value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>), selector: Readonly<{ resultOf: "echoResult" }>): LeanValue<(Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>)>;
export function copyValue(value: (Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>), selector: Readonly<{ parameterOf: readonly ["echoResult", 0 | "arg0" | "value"] }>): LeanValue<(Readonly<{ ok: Bundle }> | Readonly<{ error: Ticket }>)>;
export function copyValue(value: TicketRow, selector: Readonly<{ resultOf: "echoRow" }>): LeanValue<TicketRow>;
export function copyValue(value: TicketRow, selector: Readonly<{ parameterOf: readonly ["echoRow", 0 | "arg0" | "value"] }>): LeanValue<TicketRow>;
export function copyValue(value: readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]], selector: Readonly<{ resultOf: "echoTuple" }>): LeanValue<readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]]>;
export function copyValue(value: readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]], selector: Readonly<{ parameterOf: readonly ["echoTuple", 0 | "arg0" | "value"] }>): LeanValue<readonly [Ticket, readonly [(Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: Ticket }>), Payload]]>;
export function copyValue(value: Choice, selector: Readonly<{ resultOf: "echoVariant" }>): LeanValue<Choice>;
export function copyValue(value: Choice, selector: Readonly<{ parameterOf: readonly ["echoVariant", 0 | "arg0" | "value"] }>): LeanValue<Choice>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["label", 0 | "arg0" | "ticket"] }>): LeanValue<Ticket>;
export function copyValue(value: Callback1c7ca1b5fa50cc510968Lease, selector: Readonly<{ resultOf: "makeRecord" }>): LeanValue<Callback1c7ca1b5fa50cc510968Lease>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["makeRecord", 0 | "arg0" | "captured"] }>): LeanValue<Bundle>;
export function copyValue(value: Callback04b7f16629c5ecb96edaLease, selector: Readonly<{ resultOf: "makeRecursive" }>): LeanValue<Callback04b7f16629c5ecb96edaLease>;
export function copyValue(value: Tree, selector: Readonly<{ parameterOf: readonly ["makeRecursive", 0 | "arg0" | "captured"] }>): LeanValue<Tree>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "mixedTicket" }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["mixedTicket", 0 | "arg0" | "owner"] }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["mixedTicket", 1 | "arg1" | "consumed"] }>): LeanValue<Ticket>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ resultOf: "moveArray" }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: ReadonlyArray<Ticket>, selector: Readonly<{ parameterOf: readonly ["moveArray", 0 | "arg0" | "value"] }>): LeanValue<ReadonlyArray<Ticket>>;
export function copyValue(value: Bundle, selector: Readonly<{ resultOf: "moveRecord" }>): LeanValue<Bundle>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["moveRecord", 0 | "arg0" | "value"] }>): LeanValue<Bundle>;
export function copyValue(value: Callback8888ca73758942c958fdLease, selector: Readonly<{ parameterOf: readonly ["moveRecord", 1 | "arg1" | "callback"] }>): LeanValue<Callback8888ca73758942c958fdLease>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "newTicket" }>): LeanValue<Ticket>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["payload", 0 | "arg0" | "value"] }>): LeanValue<Bundle>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "primary" }>): LeanValue<Ticket>;
export function copyValue(value: Bundle, selector: Readonly<{ parameterOf: readonly ["primary", 0 | "arg0" | "value"] }>): LeanValue<Bundle>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "retainTicket" }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["retainTicket", 0 | "arg0" | "ticket"] }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["serial", 0 | "arg0" | "ticket"] }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ resultOf: "transferTicket" }>): LeanValue<Ticket>;
export function copyValue(value: Ticket, selector: Readonly<{ parameterOf: readonly ["transferTicket", 0 | "arg0" | "value"] }>): LeanValue<Ticket>;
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
