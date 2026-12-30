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
export declare const bundle: CheckedOperation<"lean:Owned.bundle", Parameters<typeof ordinary.bundle>, ReturnType<typeof ordinary.bundle>>;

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
export declare const callbackRecord: CheckedOperation<"lean:Owned.callbackRecord", Parameters<typeof ordinary.callbackRecord>, ReturnType<typeof ordinary.callbackRecord>>;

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
export declare const callbackRecursive: CheckedOperation<"lean:Owned.callbackRecursive", Parameters<typeof ordinary.callbackRecursive>, ReturnType<typeof ordinary.callbackRecursive>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoAlias (Owned.lean:50). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link BundleAliasInput}. Borrowed for the call.
 * @returns {@link BundleAlias}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoAlias: CheckedOperation<"lean:Owned.echoAlias", Parameters<typeof ordinary.echoAlias>, ReturnType<typeof ordinary.echoAlias>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoArray (Owned.lean:42). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 array of {@link Ticket}. Borrowed for the call.
 * @returns array of {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoArray: CheckedOperation<"lean:Owned.echoArray", Parameters<typeof ordinary.echoArray>, ReturnType<typeof ordinary.echoArray>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoList (Owned.lean:43). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 list of {@link Ticket}. Borrowed for the call.
 * @returns list of {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoList: CheckedOperation<"lean:Owned.echoList", Parameters<typeof ordinary.echoList>, ReturnType<typeof ordinary.echoList>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoNested (Owned.lean:53). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 array of list of option of An ok value ({@link BundleInput}) or an error ({@link Ticket}). Borrowed for the call.
 * @returns array of list of option of An ok value ({@link Bundle}) or an error ({@link Ticket}). Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoNested: CheckedOperation<"lean:Owned.echoNested", Parameters<typeof ordinary.echoNested>, ReturnType<typeof ordinary.echoNested>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoOption (Owned.lean:44). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 option of {@link Ticket}. Borrowed for the call.
 * @returns option of {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoOption: CheckedOperation<"lean:Owned.echoOption", Parameters<typeof ordinary.echoOption>, ReturnType<typeof ordinary.echoOption>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoRecord (Owned.lean:48). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link BundleInput}. Borrowed for the call.
 * @returns {@link Bundle}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoRecord: CheckedOperation<"lean:Owned.echoRecord", Parameters<typeof ordinary.echoRecord>, ReturnType<typeof ordinary.echoRecord>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoRecursive (Owned.lean:52). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link TreeInput}. Borrowed for the call.
 * @returns {@link Tree}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoRecursive: CheckedOperation<"lean:Owned.echoRecursive", Parameters<typeof ordinary.echoRecursive>, ReturnType<typeof ordinary.echoRecursive>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoResult (Owned.lean:45). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 An ok value ({@link BundleInput}) or an error ({@link Ticket}). Borrowed for the call.
 * @returns An ok value ({@link Bundle}) or an error ({@link Ticket}). Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoResult: CheckedOperation<"lean:Owned.echoResult", Parameters<typeof ordinary.echoResult>, ReturnType<typeof ordinary.echoResult>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoRow (Owned.lean:51). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link TicketRowInput}. Borrowed for the call.
 * @returns {@link TicketRow}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoRow: CheckedOperation<"lean:Owned.echoRow", Parameters<typeof ordinary.echoRow>, ReturnType<typeof ordinary.echoRow>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoTuple (Owned.lean:46). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 tuple of {@link Ticket}, tuple of option of {@link Ticket}, {@link PayloadInput}. Borrowed for the call.
 * @returns tuple of {@link Ticket}, tuple of option of {@link Ticket}, {@link Payload}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoTuple: CheckedOperation<"lean:Owned.echoTuple", Parameters<typeof ordinary.echoTuple>, ReturnType<typeof ordinary.echoTuple>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.echoVariant (Owned.lean:49). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link ChoiceInput}. Borrowed for the call.
 * @returns {@link Choice}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const echoVariant: CheckedOperation<"lean:Owned.echoVariant", Parameters<typeof ordinary.echoVariant>, ReturnType<typeof ordinary.echoVariant>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.label (Owned.lean:35). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Borrowed for the call.
 * @returns string.
 * @throws If an argument fails a boundary check.
 */
export declare const label: CheckedOperation<"lean:Owned.label", Parameters<typeof ordinary.label>, ReturnType<typeof ordinary.label>>;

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
export declare const makeRecord: CheckedOperation<"lean:Owned.makeRecord", Parameters<typeof ordinary.makeRecord>, ReturnType<typeof ordinary.makeRecord>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.makeRecursive (Owned.lean:61). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link TreeInput}. Borrowed for the call.
 * @returns {@link Callback04b7f16629c5ecb96edaLease}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const makeRecursive: CheckedOperation<"lean:Owned.makeRecursive", Parameters<typeof ordinary.makeRecursive>, ReturnType<typeof ordinary.makeRecursive>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.mixedTicket (Owned.lean:84). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Borrowed for the call.
 * @param owner1 {@link Ticket}. Transfers ownership at handoff.
 * @returns {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const mixedTicket: CheckedOperation<"lean:Owned.mixedTicket", Parameters<typeof ordinary.mixedTicket>, ReturnType<typeof ordinary.mixedTicket>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.moveArray (Owned.lean:90). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 array of {@link Ticket}. Transfers ownership at handoff.
 * @returns array of {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export declare const moveArray: CheckedOperation<"lean:Owned.moveArray", Parameters<typeof ordinary.moveArray>, ReturnType<typeof ordinary.moveArray>>;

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
export declare const moveRecord: CheckedOperation<"lean:Owned.moveRecord", Parameters<typeof ordinary.moveRecord>, ReturnType<typeof ordinary.moveRecord>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.newTicket (Owned.lean:33). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 Nonnegative integer.
 * @param owner1 string.
 * @returns {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export declare const newTicket: CheckedOperation<"lean:Owned.newTicket", Parameters<typeof ordinary.newTicket>, ReturnType<typeof ordinary.newTicket>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.payload (Owned.lean:41). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link BundleInput}. Borrowed for the call.
 * @returns {@link Payload}.
 * @throws If an argument fails a boundary check.
 */
export declare const payload: CheckedOperation<"lean:Owned.payload", Parameters<typeof ordinary.payload>, ReturnType<typeof ordinary.payload>>;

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
export declare const primary: CheckedOperation<"lean:Owned.primary", Parameters<typeof ordinary.primary>, ReturnType<typeof ordinary.primary>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.retainTicket (Owned.lean:36). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Borrowed for the call.
 * @returns {@link Ticket}. Borrowed from owner0; expires with its owner.
 * @throws If an argument fails a boundary check.
 */
export declare const retainTicket: CheckedOperation<"lean:Owned.retainTicket", Parameters<typeof ordinary.retainTicket>, ReturnType<typeof ordinary.retainTicket>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.serial (Owned.lean:34). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Borrowed for the call.
 * @returns Nonnegative integer.
 * @throws If an argument fails a boundary check.
 */
export declare const serial: CheckedOperation<"lean:Owned.serial", Parameters<typeof ordinary.serial>, ReturnType<typeof ordinary.serial>>;

/**
 * Independent corpus contract.
 *
 * Lean: Owned.transferTicket (Owned.lean:83). [Source metadata](./metadata/compiler/binding-ir.json)
 * @param owner0 {@link Ticket}. Transfers ownership at handoff.
 * @returns {@link Ticket}. Dispose when finished.
 * @throws If an argument fails a boundary check.
 */
export declare const transferTicket: CheckedOperation<"lean:Owned.transferTicket", Parameters<typeof ordinary.transferTicket>, ReturnType<typeof ordinary.transferTicket>>;
