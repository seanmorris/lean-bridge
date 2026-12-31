import type * as ordinary from "./index.js";

declare const checkedInputs: unique symbol;
export type CheckedInputs<Id extends string> = { readonly [checkedInputs]: Id };
export type CheckResult<T> = { ok: true; value: T } | { ok: false; error: unknown };
export interface CheckedOperation<Id extends string, Args extends unknown[], Output> {
  /** Run the function. Borrowed resources must still be valid. */
  (value: CheckedInputs<Id>): Output;
  /** Check the arguments without transferring resources. Throw on failure. */
  create(...args: Args): CheckedInputs<Id>;
  /** Check the arguments without running the operation or extending a borrow. */
  tryCreate(...args: Args): CheckResult<CheckedInputs<Id>>;
}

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
export declare const bundle: CheckedOperation<"lean:Owned.bundle", Parameters<typeof ordinary.bundle>, ReturnType<typeof ordinary.bundle>>;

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
export declare const callbackRecord: CheckedOperation<"lean:Owned.callbackRecord", Parameters<typeof ordinary.callbackRecord>, ReturnType<typeof ordinary.callbackRecord>>;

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
export declare const callbackRecursive: CheckedOperation<"lean:Owned.callbackRecursive", Parameters<typeof ordinary.callbackRecursive>, ReturnType<typeof ordinary.callbackRecursive>>;

/**
 * Call Owned.echoAlias.
 *
 * Lean: Owned.echoAlias (Owned.lean:50). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link BundleAliasInput}. Borrowed for the call.
 * @returns {@link BundleAlias}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoAlias: CheckedOperation<"lean:Owned.echoAlias", Parameters<typeof ordinary.echoAlias>, ReturnType<typeof ordinary.echoAlias>>;

/**
 * Call Owned.echoArray.
 *
 * Lean: Owned.echoArray (Owned.lean:42). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value array of {@link Ticket}. Borrowed for the call.
 * @returns array of {@link Ticket}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoArray: CheckedOperation<"lean:Owned.echoArray", Parameters<typeof ordinary.echoArray>, ReturnType<typeof ordinary.echoArray>>;

/**
 * Call Owned.echoList.
 *
 * Lean: Owned.echoList (Owned.lean:43). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value list of {@link Ticket}. Borrowed for the call.
 * @returns list of {@link Ticket}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoList: CheckedOperation<"lean:Owned.echoList", Parameters<typeof ordinary.echoList>, ReturnType<typeof ordinary.echoList>>;

/**
 * Call Owned.echoNested.
 *
 * Lean: Owned.echoNested (Owned.lean:53). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value array of list of option of An ok value ({@link BundleInput}) or an error ({@link Ticket}). Borrowed for the call.
 * @returns array of list of option of An ok value ({@link Bundle}) or an error ({@link Ticket}). Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoNested: CheckedOperation<"lean:Owned.echoNested", Parameters<typeof ordinary.echoNested>, ReturnType<typeof ordinary.echoNested>>;

/**
 * Call Owned.echoOption.
 *
 * Lean: Owned.echoOption (Owned.lean:44). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value option of {@link Ticket}. Borrowed for the call.
 * @returns option of {@link Ticket}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoOption: CheckedOperation<"lean:Owned.echoOption", Parameters<typeof ordinary.echoOption>, ReturnType<typeof ordinary.echoOption>>;

/**
 * Call Owned.echoRecord.
 *
 * Lean: Owned.echoRecord (Owned.lean:48). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link BundleInput}. Borrowed for the call.
 * @returns {@link Bundle}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoRecord: CheckedOperation<"lean:Owned.echoRecord", Parameters<typeof ordinary.echoRecord>, ReturnType<typeof ordinary.echoRecord>>;

/**
 * Call Owned.echoRecursive.
 *
 * Lean: Owned.echoRecursive (Owned.lean:52). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link TreeInput}. Borrowed for the call.
 * @returns {@link Tree}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoRecursive: CheckedOperation<"lean:Owned.echoRecursive", Parameters<typeof ordinary.echoRecursive>, ReturnType<typeof ordinary.echoRecursive>>;

/**
 * Call Owned.echoResult.
 *
 * Lean: Owned.echoResult (Owned.lean:45). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value An ok value ({@link BundleInput}) or an error ({@link Ticket}). Borrowed for the call.
 * @returns An ok value ({@link Bundle}) or an error ({@link Ticket}). Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoResult: CheckedOperation<"lean:Owned.echoResult", Parameters<typeof ordinary.echoResult>, ReturnType<typeof ordinary.echoResult>>;

/**
 * Call Owned.echoRow.
 *
 * Lean: Owned.echoRow (Owned.lean:51). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link TicketRowInput}. Borrowed for the call.
 * @returns {@link TicketRow}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoRow: CheckedOperation<"lean:Owned.echoRow", Parameters<typeof ordinary.echoRow>, ReturnType<typeof ordinary.echoRow>>;

/**
 * Call Owned.echoTuple.
 *
 * Lean: Owned.echoTuple (Owned.lean:46). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value tuple of {@link Ticket}, tuple of option of {@link Ticket}, {@link PayloadInput}. Borrowed for the call.
 * @returns tuple of {@link Ticket}, tuple of option of {@link Ticket}, {@link Payload}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoTuple: CheckedOperation<"lean:Owned.echoTuple", Parameters<typeof ordinary.echoTuple>, ReturnType<typeof ordinary.echoTuple>>;

/**
 * Call Owned.echoVariant.
 *
 * Lean: Owned.echoVariant (Owned.lean:49). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link ChoiceInput}. Borrowed for the call.
 * @returns {@link Choice}. Borrowed from value; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoVariant: CheckedOperation<"lean:Owned.echoVariant", Parameters<typeof ordinary.echoVariant>, ReturnType<typeof ordinary.echoVariant>>;

/**
 * Call Owned.label.
 *
 * Lean: Owned.label (Owned.lean:35). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param ticket {@link Ticket}. Borrowed for the call.
 * @returns string.
 * @throws If an argument fails a boundary check.
 */
export declare const label: CheckedOperation<"lean:Owned.label", Parameters<typeof ordinary.label>, ReturnType<typeof ordinary.label>>;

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
export declare const makeRecord: CheckedOperation<"lean:Owned.makeRecord", Parameters<typeof ordinary.makeRecord>, ReturnType<typeof ordinary.makeRecord>>;

/**
 * Call Owned.makeRecursive.
 *
 * Lean: Owned.makeRecursive (Owned.lean:61). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param captured {@link TreeInput}. Borrowed for the call.
 * @returns {@link Callback04b7f16629c5ecb96edaLease}. Borrowed from captured; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const makeRecursive: CheckedOperation<"lean:Owned.makeRecursive", Parameters<typeof ordinary.makeRecursive>, ReturnType<typeof ordinary.makeRecursive>>;

/**
 * Call Owned.mixedTicket.
 *
 * Lean: Owned.mixedTicket (Owned.lean:84). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner {@link Ticket}. Borrowed for the call.
 * @param consumed {@link Ticket}. Transfers ownership at handoff.
 * @returns {@link Ticket}. Borrowed from owner; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const mixedTicket: CheckedOperation<"lean:Owned.mixedTicket", Parameters<typeof ordinary.mixedTicket>, ReturnType<typeof ordinary.mixedTicket>>;

/**
 * Call Owned.moveArray.
 *
 * Lean: Owned.moveArray (Owned.lean:90). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value array of {@link Ticket}. Transfers ownership at handoff.
 * @returns array of {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export declare const moveArray: CheckedOperation<"lean:Owned.moveArray", Parameters<typeof ordinary.moveArray>, ReturnType<typeof ordinary.moveArray>>;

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
export declare const moveRecord: CheckedOperation<"lean:Owned.moveRecord", Parameters<typeof ordinary.moveRecord>, ReturnType<typeof ordinary.moveRecord>>;

/**
 * Call Owned.newTicket.
 *
 * Lean: Owned.newTicket (Owned.lean:33). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param serial Nonnegative integer.
 * @param label string.
 * @returns {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export declare const newTicket: CheckedOperation<"lean:Owned.newTicket", Parameters<typeof ordinary.newTicket>, ReturnType<typeof ordinary.newTicket>>;

/**
 * Call Owned.payload.
 *
 * Lean: Owned.payload (Owned.lean:41). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link BundleInput}. Borrowed for the call.
 * @returns {@link Payload}.
 * @throws If an argument fails a boundary check.
 */
export declare const payload: CheckedOperation<"lean:Owned.payload", Parameters<typeof ordinary.payload>, ReturnType<typeof ordinary.payload>>;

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
export declare const primary: CheckedOperation<"lean:Owned.primary", Parameters<typeof ordinary.primary>, ReturnType<typeof ordinary.primary>>;

/**
 * Call Owned.retainTicket.
 *
 * Lean: Owned.retainTicket (Owned.lean:36). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param ticket {@link Ticket}. Borrowed for the call.
 * @returns {@link Ticket}. Borrowed from ticket; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const retainTicket: CheckedOperation<"lean:Owned.retainTicket", Parameters<typeof ordinary.retainTicket>, ReturnType<typeof ordinary.retainTicket>>;

/**
 * Call Owned.serial.
 *
 * Lean: Owned.serial (Owned.lean:34). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param ticket {@link Ticket}. Borrowed for the call.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare const serial: CheckedOperation<"lean:Owned.serial", Parameters<typeof ordinary.serial>, ReturnType<typeof ordinary.serial>>;

/**
 * Call Owned.transferTicket.
 *
 * Lean: Owned.transferTicket (Owned.lean:83). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param value {@link Ticket}. Transfers ownership at handoff.
 * @returns {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export declare const transferTicket: CheckedOperation<"lean:Owned.transferTicket", Parameters<typeof ordinary.transferTicket>, ReturnType<typeof ordinary.transferTicket>>;
