/**
 * Staged npm callable transport, scoped to one prepared shared Wasm runtime.
 * Callback exceptions stay in JavaScript until Lean returns and cleanup completes.
 *
 * @file
 */
import {
	assertComponentCallableAbi, componentCallableCapacity, componentCallableDepth
	, assertSynchronousCallback, callbackValidationFailure
} from "../abi/component-callables.mjs";
import { componentScalarAbi, scalarCopyLimit, scalarFrameHeaderBytes, scalarSlotBytes } from "../abi/component-scalars.mjs";
import { readComponentScalarSlot, writeComponentScalarSlot } from "./component-scalar-codec.mjs";
import { componentStructuredCallableAbi, assertComponentStructuredCallableAbi } from "../abi/component-structured-callables.mjs";
import { createComponentRecursiveBudget } from "../abi/component-recursive.mjs";
import { createComponentStructuredCallableProtocol } from "./component-structured-callable-runtime.mjs";

const encoder = new TextEncoder();
const required = ["_bridge_callable_abi", "_bridge_callable_invoke", "_bridge_callable_release", "_bridge_scalar_frame_validate", "_bridge_scalar_frame_clear", "_malloc", "_free"];
const runtimes = new WeakSet();
const recoveries = new WeakMap();
const tokenValid = token => Number.isInteger(token) && token > 0 && token <= 0xffffffff;

const withRecovery = (operation, recovery) => {
	assertSynchronousCallback(operation);
	const callback = (...args) => Reflect.apply(operation, undefined, args);
	recoveries.set(callback, recovery);
	return Object.freeze(callback);
};

const prepareCallback = (source, wrapped) => {
	if(recoveries.has(source)) recoveries.set(wrapped, recoveries.get(source));
	return wrapped;
};

/**
 * Own callbacks and closure leases for a shared heap, without exposing raw tokens.
 * Call bind only after the loader has authenticated a descriptor and its side module.
 *
 * @param module - Prepared Emscripten module implementing the private callable helpers.
 */
export const createComponentCallableRuntime = module => {
	if(runtimes.has(module)) throw new TypeError("Component callable runtime already initialized");
	if(required.some(name => typeof module[name] !== "function") || module.bridgeCallableDispatch !== undefined) throw new TypeError("Shared runtime lacks the component callable ABI");
	if(module._bridge_callable_abi() !== 1) throw new TypeError("Unsupported component callable runtime version");
	const callbacks = new Map(), leases = new Map(), frames = [];
	let nextToken = 0, poisoned = false;
	const requireOpen = () => {
		if(poisoned) throw new Error("Component callable runtime is poisoned");
		try
		{
			if(module._bridge_lean_runtime_status && module._bridge_lean_runtime_status() !== 2)
				throw new Error("Component callable runtime is retired");
		}
		catch(error)
		{ poisoned = true; throw error; }
	};
	const retired = () => {
		try
		{ requireOpen(); return false; }
		catch
		{ return true; }
	};
	const record = (frame, error) => {
		if(frame && !frame.failed)
		{ frame.failed = true; frame.error = error; }
	};
	const cleanup = (operation, failing = false) => {
		if(poisoned) return;
		try
		{ requireOpen(); operation(); }
		catch(error)
		{ poisoned = true; if(!failing) throw error; }
	};
	const readNative = operation => {
		try
		{ return operation(); }
		catch(error)
		{
			if(!(error instanceof RangeError && error.message === "Component copy budget exceeded")) poisoned = true;
			throw error;
		}
	};
	const allocate = bytes => {
		requireOpen();
		if(!Number.isSafeInteger(bytes) || bytes < 0 || bytes > scalarCopyLimit) throw new RangeError("Component copy budget exceeded");
		let pointer;
		try
		{ pointer = module._malloc(Math.max(1, bytes)); }
		catch(error)
		{ poisoned = true; throw error; }
		if(!pointer) throw new Error("Component allocation failed");
		if(!Number.isInteger(pointer) || pointer < 0 || pointer % 8 || pointer + Math.max(1, bytes) > module.HEAP8.length)
		{ poisoned = true; throw new Error("Invalid component allocation"); }
		return pointer;
	};
	const charge = (frame, bytes) => frame.budget.charge(bytes);
	const withKind = (key, operation) => {
		const bytes = encoder.encode(`${key}\0`), pointer = allocate(bytes.length);
		let failing = false;
		try
		{ module.HEAP8.set(bytes, pointer); return operation(pointer); }
		catch(error)
		{ failing = true; throw error; }
		finally
		{ cleanup(() => module._free(pointer), failing); }
	};
	const releaseNative = state => {
		if(state.active || state.released) return;
		state.released = true; leases.delete(state.token);
		if(!retired())
		{
			try
			{ withKind(state.signature.key, key => module._bridge_callable_release(state.token, key)); }
			catch(error)
			{ poisoned = true; throw error; }
		}
	};
	const release = state => {
		if(state.disposed) return false;
		state.disposed = true;
		finalizer?.unregister(state);
		releaseNative(state);
		return true;
	};
	// Finalizers only enqueue work. Explicit dispose remains the deterministic API.
	const finalizer = typeof FinalizationRegistry === "function" ? new FinalizationRegistry(state => {
		queueMicrotask(() => {
			try
			{ release(state); }
			catch { /* The runtime is poisoned by release. */ }
		});
	}) : null;
	const owned = (token, signature, protocol = null) => {
		if(!tokenValid(token) || leases.has(token))
		{ poisoned = true; throw new TypeError("Invalid or duplicate Lean closure token"); }
		const state = { token, signature, disposed: false, active: 0, released: false };
		if(leases.size >= componentCallableCapacity)
		{
			withKind(signature.key, key => module._bridge_callable_release(token, key));
			throw new RangeError("Lean closure registry is full");
		}
		leases.set(token, state);
		try
		{
			const callable = (...args) => {
				requireOpen();
				if(state.disposed) throw new Error("Lean closure is disposed");
				state.active++;
				let failing = false;
				try
				{
					return withKind(signature.key, key => {
						const operation = frame => module._bridge_callable_invoke(token, key, frame);
						return protocol ? protocol.call(operation, signature, args) : call(operation, signature, args, new Map());
					});
				}
				catch(error)
				{ failing = true; throw error; }
				finally
				{ state.active--; if(state.disposed) cleanup(() => releaseNative(state), failing); }
			};
			Object.defineProperties(callable, {
				disposed: { get: () => state.disposed || retired() }
				, dispose: { value: () => release(state) }
				, [Symbol.dispose]: { value: () => { release(state); } }
			});
			finalizer?.register(callable, state, state);
			return Object.freeze(callable);
		}
		catch(error)
		{ cleanup(() => release(state), true); throw error; }
	};
	const register = (value, signature, scope, argument, protocol = null) => {
		try
		{ assertSynchronousCallback(value); }
		catch(error)
		{ throw callbackValidationFailure(error, "callback.input", argument, []); }
		if(callbacks.size >= componentCallableCapacity || nextToken === 0xffffffff) throw new RangeError("Host callback registry is full or exhausted");
		const token = ++nextToken;
		callbacks.set(token, { value, signature, scope, protocol, argument
			, hasRecovery: recoveries.has(value)
			, recovery: recoveries.get(value) }); scope.callbacks.push(token);
		return token;
	};
	const checkedFrame = (frame, size, argc, version, status) => {
		const data = new DataView(module.HEAP8.buffer);
		const actual = data.getUint32(frame, true);
		if(status === 1 && actual === version + 0x80000000
			&& data.getUint32(frame + 4, true) === size && data.getUint32(frame + 12, true) === argc
			&& !data.getBigUint64(frame + 16, true) && !data.getBigUint64(frame + 24, true))
			throw new Error("This component must be rebuilt to validate inputs separately");
		const malformed = actual !== version || data.getUint32(frame + 4, true) !== size
			|| data.getUint32(frame + 12, true) !== argc || data.getUint32(frame + 8, true) !== status
			|| data.getUint32(frame + 16, true) !== (status ? 0 : 0xfffffffd)
			|| data.getUint32(frame + 20, true) || data.getBigUint64(frame + 24, true);
		if(malformed)
		{
			poisoned = true;
			throw new TypeError("Invalid callable validation acknowledgment");
		}
	};
	const call = (operation, signature, args, types, validateOnly = false) => {
		requireOpen();
		if(!Array.isArray(args) || args.length !== signature.parameters.length) throw new TypeError(`Expected ${signature.parameters.length} arguments`);
		if(frames.length >= componentCallableDepth) throw new RangeError("Component callable reentry limit (64) exceeded");
		const scope = { validateOnly, failed: false, error: undefined, budget: createComponentRecursiveBudget(), callbacks: [], allocations: [], spans: [] };
		let frame = 0, pendingLease = 0, failing = false;
		const arena = bytes => {
			const pointer = allocate(bytes); scope.allocations.push(pointer); scope.spans.push({ pointer, bytes: Math.max(1, bytes) }); return pointer;
		};
		scope.allocate = arena;
		frames.push(scope);
		try
		{
			const size = scalarFrameHeaderBytes + scalarSlotBytes * args.length;
			frame = arena(size); module.HEAP8.fill(0, frame, frame + size);
			let data = new DataView(module.HEAP8.buffer);
			data.setUint32(frame, validateOnly ? componentScalarAbi | 0x80000000 : componentScalarAbi, true);
			data.setUint32(frame + 4, size, true); data.setUint32(frame + 12, args.length, true);
			for(const [index, type] of signature.parameters.entries())
			{
				let value = args[index];
				if(type.kind === "named")
				{
					value = register(value, types.get(type.id), scope, index);
				}
				try
				{ writeComponentScalarSlot(module, frame + scalarFrameHeaderBytes + index * scalarSlotBytes, type.kind === "named" ? "uint32" : type.name, value, bytes => { charge(scope, bytes); return arena(bytes); }); }
				catch(error)
				{
					if(poisoned || signature.bindingId) throw error;
					throw callbackValidationFailure(error, "closure.argument", index, []);
				}
			}
			let status;
			try
			{ status = operation(frame); }
			catch(error)
			{ poisoned = true; throw error; }
			requireOpen();
			data = new DataView(module.HEAP8.buffer);
			if(validateOnly)
			{
				if(status === 6) throw new Error(`Component callable call failed (${status})`);
				checkedFrame(frame, size, args.length, componentScalarAbi, status);
				if(scope.failed) throw scope.error;
				if(status) throw new Error(`Component callable call failed (${status})`);
				return;
			}
			if(signature.result.kind === "named")
			{
				// A failed call can still have populated an owned result. Never lose it.
				try
				{ pendingLease = readComponentScalarSlot(module, frame + 16, "uint32"); }
				catch { /* The ordinary result check below reports malformed slots. */ }
			}
			if(status !== 0 || data.getUint32(frame + 8, true) !== 0) throw new Error(`Component callable call failed (${status})`);
			const result = readNative(() => readComponentScalarSlot(module, frame + 16, signature.result.kind === "named" ? "uint32" : signature.result.name, bytes => charge(scope, bytes)));
			if(scope.failed) throw scope.error;
			if(signature.result.kind === "named")
			{
				pendingLease = 0; // owned either accepts the lease or releases it on failure.
				return owned(result, types.get(signature.result.id));
			}
			return result;
		}
		catch(error)
		{ failing = true; if(scope.failed) throw scope.error; throw error; }
		finally
		{
			for(const token of scope.callbacks) callbacks.delete(token);
			frames.pop();
			cleanup(() => {
				if(tokenValid(pendingLease) && !leases.has(pendingLease) && !poisoned)
					withKind(types.get(signature.result.id).key, key => module._bridge_callable_release(pendingLease, key));
				if(frame) module._bridge_scalar_frame_clear(frame);
				for(const pointer of scope.allocations.reverse()) module._free(pointer);
			}, failing);
		}
	};
	const dispatch = (token, key, frame) => {
		const current = frames.at(-1), callback = callbacks.get(token), allocations = [];
		try
		{
			requireOpen();
			if(!current || !callback || !frames.includes(callback.scope) || callback.signature.key !== key) throw new TypeError("Expired or wrong-signature host callback");
			if(callback.scope.failed || current.failed) return 8;
			if(callback.protocol) return callback.protocol.dispatch(callback, current, frame);
			if(current.validateOnly || callback.scope.validateOnly) throw new TypeError("Unexpected callback during input validation");
			const args = readNative(() => {
				if(module._bridge_scalar_frame_validate(frame, callback.signature.parameters.length) !== 0 || new DataView(module.HEAP8.buffer).getUint32(frame + 8, true) !== 0) throw new TypeError("Invalid callback frame");
				return callback.signature.parameters.map((type, index) => readComponentScalarSlot(module, frame + scalarFrameHeaderBytes + index * scalarSlotBytes, type.name, bytes => charge(current, bytes)));
			});
			const result = Reflect.apply(callback.value, undefined, args);
			requireOpen();
			if(callback.scope.failed || current.failed) return 8;
			try
			{
				writeComponentScalarSlot(module, frame + 16, callback.signature.result.name, result, bytes => {
					charge(current, bytes); const pointer = allocate(bytes); allocations.push(pointer); return pointer;
				});
			}
			catch(error)
			{
				if(poisoned) throw error;
				throw callbackValidationFailure(error, "callback.result", callback.argument, ["result"]);
			}
			if(allocations.length)
			{
				const data = new DataView(module.HEAP8.buffer);
				data.setUint32(frame + 20, data.getUint32(frame + 20, true) | 2, true);
				allocations.length = 0; // The C trampoline now owns the copied result.
			}
			return 0;
		}
		catch(error)
		{ record(current, error); record(callback?.scope, error); return 8; }
		finally
		{
			try
			{ cleanup(() => { for(const pointer of allocations) module._free(pointer); }); }
			catch(error)
			{ record(current, error); record(callback?.scope, error); }
		}
	};
	Object.defineProperty(module, "bridgeCallableDispatch", { value: dispatch });
	runtimes.add(module);
	return Object.freeze({
		assertOpen: requireOpen
		, poison: () => { poisoned = true; }
		, bind: (descriptor, operations) => {
			requireOpen();
			const structured = descriptor.version === componentStructuredCallableAbi;
			(structured ? assertComponentStructuredCallableAbi : assertComponentCallableAbi)(descriptor);
			const abi = structuredClone(descriptor);
			const protocol = structured ? createComponentStructuredCallableProtocol(module, {
				frames, callbacks, requireOpen, register, owned, checkedFrame
				, poison: () => { poisoned = true; }, isPoisoned: () => poisoned
				, releaseUnreturned: (token, signature) => {
					if(!tokenValid(token) || leases.has(token)) throw new TypeError("Invalid or duplicate Lean closure token");
					withKind(signature.key, key => module._bridge_callable_release(token, key));
				}
			}, abi) : null;
			const types = new Map(abi.callbacks.map(signature => [signature.id, signature]));
			const exports = new Map(abi.exports.map(signature => {
				const operation = operations.get(signature.bindingId);
				if(typeof operation !== "function") throw new TypeError("Missing compiled callable operation");
				return [signature.bindingId, (args, check) => protocol
					? protocol.call(operation, signature, args, check)
					: call(operation, signature, args, types, check)];
			}));
			return Object.freeze({
				withRecovery
				, prepareCallback
				, check: (id, args) => {
					const operation = exports.get(id);
					if(!operation) throw new TypeError(`Unknown Lean declaration ${id}`);
					return operation(args, true);
				}
				, call: (id, args) => {
					const operation = exports.get(id);
					if(!operation) throw new TypeError(`Unknown Lean declaration ${id}`);
					return operation(args);
				}
			});
		}
	});
};
