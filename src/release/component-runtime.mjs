/**
 * Private runtime loader and scalar-frame transport, also exercised directly in tests.
 *
 * @file
 */
import {
	assertComponentSignature, componentScalarAbi,
	scalarCopyLimit, scalarFrameHeaderBytes, scalarSlotBytes,
} from "../abi/component-scalars.mjs";
import { readComponentScalarSlot, writeComponentScalarSlot } from "./component-scalar-codec.mjs";
import { assertComponentCallableBindings, componentCallableSignatureText } from "../abi/component-callables.mjs";
import { createComponentCallableRuntime } from "./component-callable-runtime.mjs";
import { assertComponentCopiedBindings, componentCopiedAbi } from "../abi/component-copied.mjs";
import { compileComponentCopiedCall } from "./component-copied-runtime.mjs";
import { componentRecordAbi, componentCompoundAbi, componentNominalAbi, assertComponentRecordBindings } from "../abi/component-records.mjs";
import { componentRecursiveAbi, assertComponentRecursiveBindings } from "../abi/component-recursive-abi.mjs";
import { componentStructuredCallableAbi, assertComponentStructuredCallableBindings, componentStructuredCallableSignatureText } from "../abi/component-structured-callables.mjs";
import { componentOwnedWasmAbi, componentOwnedWasmTransferAbi, componentOwnedWasmBorrowAbi, componentOwnedWasmReceiverAbi, componentOwnedWasmCallbackResultAbi, assertComponentOwnedWasmBindings } from "../abi/component-owned-wasm.mjs";
import { createOwnedWasmComponentRuntime } from "./owned-wasm-component-runtime.mjs";
import { assertJavaScriptIOAbi, componentImmediateIOAbi, componentSyncIOAbi } from "../abi/component-sync-io.mjs";
import { abandonImmediateCursors } from "./component-immediate-cursors.mjs";
import { validateJavaScriptWasmControl } from "../abi/component-wasm-control.mjs";
import { bindJavaScriptIO } from "./component-sync-io-runtime.mjs";
import { componentHostIOAbi, componentHostRecordIOAbi, javaScriptHostIOAbi, validateJavaScriptHostModules } from "../abi/component-host-io.mjs";
import { canonicalizeJsonValue } from "../binding-ir/canonical.mjs";
import { javaScriptHostMembers } from "../backends/javascript/host-members.mjs";
import { installWasmHostDomain } from "../runtime/wasm-host-loader.mjs";
import { bindJavaScriptHostExports } from "../runtime/wasm-host-exports.mjs";
import {phpWasmHostMembers} from "../backends/php/host-members.mjs";

const encoder = new TextEncoder();
const digest = async bytes => [...new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes))]
	.map(byte => byte.toString(16).padStart(2, "0")).join("");

const readArtifact = async url => {
	if(url.protocol === "file:")
	{
		const { readFile } = await import("node:fs/promises");
		return new Uint8Array(await readFile(url));
	}
	const response = await fetch(url);
	if(!response.ok) throw new Error(`Unable to read Lean component: HTTP ${response.status}`);
	return new Uint8Array(await response.arrayBuffer());
};

/**
 * Allocates one call arena; the generated C adapter consumes owned Lean arguments.
 *
 * @param module - Initialized Emscripten module owning the shared memory and allocation helpers.
 * @param operation - Compiled scalar adapter invoked once with the allocated frame pointer.
 * @param signature - Pure primitive parameter and result types for this call.
 * @param args - Host arguments in declaration order.
 * @param lifecycle - Shared retirement checks when called through the loader.
 */
export const callComponentScalar = (module, operation, signature, args, lifecycle = null) => {
	assertComponentSignature(signature);
	if(args.length !== signature.parameters.length) throw new TypeError(`Expected ${signature.parameters.length} arguments`);
	const allocations = [];
	let unsafe = false;
	const native = operation => {
		try
		{
			lifecycle?.assertOpen();
			const result = operation(); lifecycle?.assertOpen(); return result;
		}
		catch(error)
		{
			unsafe = true;
			try
			{ lifecycle?.poison(); }
			catch { /* Preserve the native failure. */ }
			throw error;
		}
	};
	const allocate = size => {
		if(!Number.isSafeInteger(size) || size < 0 || size > scalarCopyLimit) throw new RangeError("Component copy budget exceeded");
		const pointer = native(() => module._malloc(Math.max(1, size)));
		if(!pointer) throw new Error("Component allocation failed");
		allocations.push(pointer);
		return pointer;
	};
	const view = () => new DataView(module.HEAP8.buffer);
	let frame = 0, failed = false, failure, value;
	try
	{
		const size = scalarFrameHeaderBytes + scalarSlotBytes * args.length;
		frame = allocate(size);
		module.HEAP8.fill(0, frame, frame + size);
		view().setUint32(frame, lifecycle?.validateOnly ? componentScalarAbi | 0x80000000 : componentScalarAbi, true);
		view().setUint32(frame + 4, size, true);
		view().setUint32(frame + 12, args.length, true);
		for(const [index, parameter] of signature.parameters.entries())
		{
			const slot = frame + scalarFrameHeaderBytes + index * scalarSlotBytes;
			writeComponentScalarSlot(module, slot, parameter.name, args[index], allocate);
		}
		const status = native(() => operation(frame));
		const succeeded = status === 0 && view().getUint32(frame + 8, true) === 0;
		// Cleanup follows the result's ownership bits. Validate a populated reply
		// even on failure, and quarantine malformed pointers before reentering C.
		const populated = view().getBigUint64(frame + 16, true) !== 0n || view().getBigUint64(frame + 24, true) !== 0n;
		if(lifecycle?.validateOnly && !populated && status === 1
			&& view().getUint32(frame, true) === componentScalarAbi + 0x80000000)
			throw new Error("This component must be rebuilt to validate inputs separately");
		if(succeeded && lifecycle?.validateOnly) native(() => {
			if(view().getUint32(frame, true) !== componentScalarAbi
				|| view().getUint32(frame + 16, true) !== 0xfffffffd
				|| view().getUint32(frame + 20, true) || view().getBigUint64(frame + 24, true))
				throw new Error("Invalid component validation acknowledgment");
		});
		else if(succeeded || populated) value = native(() => readComponentScalarSlot(module, frame + 16, signature.result.name));
		if(!succeeded) throw new Error(`Component scalar call failed (${status})`);
	}
	catch(error)
	{ failed = true; failure = error; }
	const cleanup = operation => {
		if(unsafe) return;
		try
		{ native(operation); }
		catch(error)
		{
			if(!failed)
			{ failed = true; failure = error; }
		}
	};
	if(frame) cleanup(() => module._bridge_scalar_frame_clear(frame));
	for(const pointer of allocations.reverse()) cleanup(() => module._free(pointer));
	if(failed) throw failure;
	return value;
};

/**
 * Creates one shared Lean heap and a deduplicating component loader.
 *
 * @param createMain - Factory for the prepared shared Emscripten runtime.
 * @param mainWasm - URL of the prepared main Wasm artifact.
 */
export const createComponentRuntime = async (createMain, mainWasm) => {
	const module = await createMain({ locateFile: path => path === "main.wasm" ? mainWasm.href : path });
	if(!module._bridge_lean_runtime_init()) throw new Error("The shared Lean runtime failed to initialize");
	if(!module.FS || !module._bridge_scalar_frame_clear) throw new Error("Shared runtime does not implement scalar ABI 2");
	const loaded = new Map();
	const callables = module._bridge_callable_abi ? createComponentCallableRuntime(module) : null;
	let poisoned = false,hostDomain;
	const poison = () => { poisoned = true; abandonImmediateCursors(module); hostDomain?.abandon();callables?.poison(); };
	const assertOpen = () => {
		if(poisoned) throw new Error("Component runtime is poisoned");
		if(module._bridge_lean_runtime_status && module._bridge_lean_runtime_status() !== 2)
		{ poison(); throw new Error("Component runtime is retired"); }
		callables?.assertOpen();
	};
	const available = () => {
		try
		{ assertOpen(); return true; }
		catch
		{ return false; }
	};
	const native = operation => {
		try
		{
			assertOpen();
			const result = operation(); assertOpen(); return result;
		}
		catch(error)
		{ poison(); throw error; }
	};
	const operationFor = (symbolName, allocationStatus) => {
		const symbol = encoder.encode(`${symbolName}\0`);
		return frame => {
			assertOpen();
			const name = native(() => module._malloc(symbol.length));
			if(!name)
			{
				if(allocationStatus !== null)
				{ new DataView(module.HEAP8.buffer).setUint32(frame + 8, allocationStatus, true); return allocationStatus; }
				throw new Error("Component call allocation failed");
			}
			let trapped = false;
			try
			{
				module.HEAP8.set(symbol, name);
				const status = module._bridge_scalar_call(name, frame);
				assertOpen(); return status;
			}
			catch(error)
			{ trapped = true; poison(); throw error; }
			finally
			{
				// A host dispatch can retire the heap without a Wasm trap.
				// Do not reenter its allocator while unwinding that call.
				if(!trapped && available()) native(() => module._free(name));
			}
		};
	};
	let linkQueue = Promise.resolve();
	let hostBrokerIntegrity = null;
	const loadComponent = descriptor => {
		assertOpen();
		descriptor = { ...descriptor, sideModule: new URL(descriptor.sideModule.href), privateAbi: structuredClone(descriptor.privateAbi), bindingIr: structuredClone(descriptor.bindingIr) };
		const host = [componentHostIOAbi, componentHostRecordIOAbi].includes(descriptor.privateAbi.version);
		if(host)
		{
			const {url,integrity} = descriptor.broker;
			descriptor.broker = { url: new URL(url.href), integrity };
			descriptor.hostImports = structuredClone(descriptor.hostImports);
		}
		const fingerprint = JSON.stringify([descriptor.buildHash
			, descriptor.integrity, descriptor.initializer
			, descriptor.privateAbi, descriptor.bindingIr
			, host ? [descriptor.hostImports, descriptor.broker.integrity] : null]);
		const existing = loaded.get(descriptor.id);
		if(existing) return existing.fingerprint === fingerprint ? existing.promise : Promise.reject(new Error(`Lean component identity conflict for ${descriptor.id}`));
		const record = { fingerprint, promise: null, linking: false };
		loaded.set(descriptor.id, record);
		record.promise = (async () => {
			const owned = [componentOwnedWasmAbi, componentOwnedWasmTransferAbi, componentOwnedWasmBorrowAbi, componentOwnedWasmReceiverAbi, componentOwnedWasmCallbackResultAbi].includes(descriptor.privateAbi.version);
			const structured = descriptor.privateAbi.version === componentStructuredCallableAbi;
			const callable = structured || descriptor.privateAbi.version === 3, copied = [componentCopiedAbi, componentRecordAbi, componentCompoundAbi, componentNominalAbi, componentRecursiveAbi].includes(descriptor.privateAbi.version);
			const io = [componentSyncIOAbi,componentImmediateIOAbi].includes(descriptor.privateAbi.version);
			let model, broker;
			if(host)
			{
				const zend=descriptor.privateAbi.owner==="php-wasm-zend";
				if(descriptor.id !== descriptor.bindingIr.component.id || descriptor.initializer !== null
					|| !/^[a-f0-9]{64}$/u.test(descriptor.broker.integrity)
					|| canonicalizeJsonValue(descriptor.privateAbi) !== canonicalizeJsonValue(javaScriptHostIOAbi(descriptor.bindingIr, descriptor.hostImports, descriptor.buildHash,zend)))
					throw new Error("JavaScript host component descriptor mismatch");
				if(module._bridge_owned_runtime_abi?.() !== 1 || !module._bridge_lean_runtime_status)
					throw new Error("Shared runtime lacks the JavaScript host initialization broker");
				model = zend?phpWasmHostMembers(descriptor.hostImports):javaScriptHostMembers(descriptor.hostImports);
			}
			else if(io)
			{
				assertJavaScriptIOAbi(descriptor.privateAbi, descriptor.bindingIr);
				if(descriptor.id !== descriptor.bindingIr.component.id || descriptor.buildHash !== descriptor.privateAbi.componentIdentity
					|| descriptor.initializer !== null) throw new Error("Synchronous IO component identity mismatch");
				if(module._bridge_owned_runtime_abi?.() !== 1) throw new Error("Shared runtime lacks the component initialization broker");
			}
			else if(owned)
			{
				if(!module._bridge_owned_runtime_abi || module._bridge_owned_runtime_abi() !== 1)
					throw new Error("Shared runtime lacks the owned component ABI; rebuild it");
				assertComponentOwnedWasmBindings(descriptor.privateAbi, descriptor.bindingIr);
				if(descriptor.id !== descriptor.privateAbi.layout.native.model.component.id
					|| descriptor.initializer !== descriptor.privateAbi.initializer)
					throw new Error("Owned component descriptor identity mismatch");
			}
			else if(callable)
			{
				if(!callables) throw new Error("Shared runtime lacks the component callable ABI; rebuild it");
				(structured ? assertComponentStructuredCallableBindings : assertComponentCallableBindings)(descriptor.privateAbi, descriptor.bindingIr);
				if(structured && (!module._bridge_recursive_abi || module._bridge_recursive_abi() !== 1
					|| ["frame_validate", "frame_clear", "receipt_count", "receipt_data"].some(name => typeof module[`_bridge_recursive_${name}`] !== "function"))) throw new Error("Shared runtime lacks the component recursive callable ABI; rebuild it");
				for(const signature of descriptor.privateAbi.callbacks)
				{
					const signatureText = structured ? componentStructuredCallableSignatureText(signature, descriptor.privateAbi.types, descriptor.privateAbi.nominalRefinements) : componentCallableSignatureText(signature);
					if((await digest(encoder.encode(signatureText))).slice(0, 40) !== signature.key) throw new Error("Component callback signature key mismatch");
				}
			}
			else if(copied)
			{
				if(!module._bridge_copied_frame_clear || !module._bridge_copied_abi || module._bridge_copied_abi() !== 1) throw new Error("Shared runtime lacks the component copied ABI; rebuild it");
				if(descriptor.privateAbi.version === componentRecursiveAbi)
				{
					if(!module._bridge_recursive_abi || module._bridge_recursive_abi() !== 1
						|| ["frame_clear", "receipt_count", "receipt_data"].some(name => typeof module[`_bridge_recursive_${name}`] !== "function")) throw new Error("Shared runtime lacks the component recursive ABI; rebuild it");
					assertComponentRecursiveBindings(descriptor.privateAbi, descriptor.bindingIr);
				}
				else if([componentRecordAbi, componentCompoundAbi, componentNominalAbi].includes(descriptor.privateAbi.version))
				{
					if(!module._bridge_record_abi || module._bridge_record_abi() !== 1) throw new Error("Shared runtime lacks the component record ABI; rebuild it");
					if([componentCompoundAbi, componentNominalAbi].includes(descriptor.privateAbi.version) && (!module._bridge_compound_abi || module._bridge_compound_abi() !== 1)) throw new Error("Shared runtime lacks the component compound ABI; rebuild it");
					if(descriptor.privateAbi.version === componentNominalAbi && (!module._bridge_nominal_abi || module._bridge_nominal_abi() !== 1)) throw new Error("Shared runtime lacks the component nominal ABI; rebuild it");
					assertComponentRecordBindings(descriptor.privateAbi, descriptor.bindingIr);
				}
				else assertComponentCopiedBindings(descriptor.privateAbi, descriptor.bindingIr);
			}
			else
			{
				if(descriptor.privateAbi.version !== componentScalarAbi || descriptor.privateAbi.dispatch !== "scalar-frame-v2") throw new Error("Unsupported component private ABI");
				for(const abi of descriptor.privateAbi.exports) assertComponentSignature(abi);
			}
			const symbols = new Set();
			const bindings = new Set();
			if(!owned && !io && !host && descriptor.bindingIr.declarations.length !== descriptor.privateAbi.exports.length) throw new Error("Component binding count mismatch");
			for(const declaration of owned || io || host ? [] : descriptor.bindingIr.declarations)
			{
				if(!callable && !copied) assertComponentSignature(declaration);
				const abi = descriptor.privateAbi.exports.find(item => item.bindingId === declaration.id);
				if(!abi || bindings.has(declaration.id) || symbols.has(abi.symbol) || !/^lean_bridge_[0-9a-f]{24}$/.test(abi.symbol)
					|| JSON.stringify(abi.parameters) !== JSON.stringify(declaration.parameters.map(item => item.type))
					|| JSON.stringify(abi.result) !== JSON.stringify(declaration.result.type)) throw new Error("Component binding signature mismatch");
				bindings.add(declaration.id);
				symbols.add(abi.symbol);
			}
			const bytes = await readArtifact(descriptor.sideModule);
			if(await digest(bytes) !== descriptor.integrity) throw new Error(`Lean component integrity mismatch for ${descriptor.id}`);
			if(io) await validateJavaScriptWasmControl(bytes, descriptor.privateAbi.controlSymbol, false);
			if(host)
			{
				broker = await readArtifact(descriptor.broker.url);
				if(await digest(broker) !== descriptor.broker.integrity) throw new Error("JavaScript host broker integrity mismatch");
				await validateJavaScriptHostModules(bytes, broker, descriptor.privateAbi);
			}
			const link = async () => {
				assertOpen();
				if(host && hostBrokerIntegrity !== null && hostBrokerIntegrity !== descriptor.broker.integrity)
					throw new Error("Conflicting JavaScript host broker on the shared runtime");
				record.linking = true;
				let domain;
				if(host)
				{
					hostBrokerIntegrity = descriptor.broker.integrity;
					try
					{ hostDomain=domain = await installWasmHostDomain(module, broker, { assertOpen, poison }); assertOpen(); }
					catch(error)
					{ poison(); throw error; }
				}
				const filename = `/lean-component-${descriptor.integrity}.wasm`;
				module.FS.writeFile(filename, bytes);
				try
{ await module.loadDynamicLibrary(filename, { global: true, loadAsync: true, nodelete: true }); }
				catch(error)
				{
					// Linking can run Wasm constructors before failing. A partially
					// initialized IO component must not share later calls' heap.
					if(io || host) poison();
					throw error;
				}
				finally
{ module.FS.unlink(filename); }
				if(host) return bindJavaScriptHostExports({ wasm: module, domain
					, abi: descriptor.privateAbi, model
					, operation: operationFor(descriptor.privateAbi.controlSymbol, null)
					, assertOpen
					, poison });
				if(io) return bindJavaScriptIO(module, descriptor.privateAbi, operationFor(descriptor.privateAbi.controlSymbol, 11), { assertOpen, poison });
				if(owned) return createOwnedWasmComponentRuntime(module, descriptor
					, operationFor(descriptor.privateAbi.controlSymbol, 3), { assertOpen, poison });
				const symbolBytes = encoder.encode(`${descriptor.initializer}\0`);
				const pointer = native(() => module._malloc(symbolBytes.length));
				if(!pointer) throw new Error("Component initializer allocation failed");
				let failed = false, failure;
				try
				{
					module.HEAP8.set(symbolBytes, pointer);
					const initialized = native(() => module._bridge_lean_component_initialize(pointer));
					const status = native(() => module._bridge_lean_component_last_error());
					if(!initialized || status) throw new Error(`Lean component initialization failed for ${descriptor.id}`);
				}
				catch(error)
				{ failed = true; failure = error; }
				if(available())
				{
					try
					{ native(() => module._free(pointer)); }
					catch(error)
					{
						if(!failed)
						{ failed = true; failure = error; }
					}
				}
				if(failed) throw failure;
				const operations = new Map(descriptor.privateAbi.exports.map(abi => {
					if(!descriptor.bindingIr.declarations.some(item => item.id === abi.bindingId)) throw new Error("Component binding identity mismatch");
					return [abi.bindingId, operationFor(abi.symbol, copied || callable ? 5 : null)];
				}));
				if(callable) return callables.bind(descriptor.privateAbi, operations);
				const calls = new Map(descriptor.privateAbi.exports.map(abi => {
					const copiedCall = copied ? compileComponentCopiedCall(module, operations.get(abi.bindingId), abi, poison, descriptor.privateAbi.version, descriptor.privateAbi.types ?? descriptor.privateAbi.records) : null;
					const call = (args, validateOnly) => {
						assertOpen();
						return copiedCall ? copiedCall(args, validateOnly)
							: callComponentScalar(module, operations.get(abi.bindingId), abi, args, { assertOpen, poison, validateOnly });
					};
					return [abi.bindingId, call];
				}));
				const dispatch = (id, args, validateOnly) => {
					const call = calls.get(id);
					if(!call) throw new TypeError(`Unknown Lean declaration ${id}`);
					return call(args, validateOnly);
				};
				return Object.freeze({
					call: (id, args) => dispatch(id, args, false)
					, check: (id, args) => dispatch(id, args, true)
				});
			};
			const promise = linkQueue.then(link);
			linkQueue = promise.catch(() => {});
			return promise;
		})().catch(error => {
			if(!record.linking && loaded.get(descriptor.id) === record) loaded.delete(descriptor.id);
			throw error;
		});
		return record.promise;
	};
	return Object.freeze({ loadComponent });
};
