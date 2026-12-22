/**
 * Typed Rust callbacks and returned Lean closures over owned value conversions.
 * Host panics resume only after the enclosing native call has returned.
 *
 * @file
 */
import { generateOwnedRustConversions } from "./owned-conversions.mjs";
import { editorOverview } from "../../binding-ir/editor-docs.mjs";
import { rustNames, rustDoc } from "./checked.mjs";
import { reserved } from "./owned-values.mjs";
import { ownedCallbackRecovery } from "../../build/owned-callback-carriers.mjs";
import { ownedRustInputTransfers } from "./owned-transfers.mjs";
import { ownedRustAnchoredTransfers, ownedRustValueCopies } from "./owned-borrows.mjs";
import { ownedRustCallbackView, ownedRustRawRecords, ownedRustRecordView } from "./owned-host-records.mjs";

const support = `
enum OwnedFailure { Error(Error), Panic(Box<dyn std::any::Any + Send>) }
struct OwnedCall {
    state: Rc<State>, budget: std::cell::RefCell<OwnedBudget>,
    failures: std::cell::RefCell<Vec<OwnedFailure>>,
}
impl OwnedCall {
    fn new(state: Rc<State>, budget: OwnedBudget) -> Self {
        Self { state, budget: std::cell::RefCell::new(budget), failures: std::cell::RefCell::new(Vec::new()) }
    }
    fn finish(&self, status: u32) -> Result<(), Error> {
        // Both native results and every host callback context are still guarded
        // while errors return or a captured panic resumes in Rust.
        let failures = std::mem::take(&mut *self.failures.borrow_mut());
        match failures.into_iter().next() {
            Some(OwnedFailure::Error(error)) => Err(error),
            Some(OwnedFailure::Panic(payload)) => std::panic::resume_unwind(payload),
            None => checked(status),
        }
    }
}
`;

/**
 * Project all exports, returned callable identities and host callback arguments.
 * Prepared Cargo admission must additionally bind the authenticated asset loader
 * and verify installed consumers on both source paths.
 *
 * @param ir - Compiler-authenticated explicit ownership contract.
 * @param options - Prepared-package runtime policy.
 * @param options.dynamic - Resolve the authenticated embedded library table.
 * @param options.transferredInputs - Enable explicit mutable input consumption.
 * @param options.anchoredResults - Preserve original owners and borrowed views.
 * @param options.receiverExports - Expose nominal methods and property accessors.
 * @param options.callbackResultAnchors - Preserve callback-local result owners.
 * @param options.hostCallbacks - The compiled adapter provides callbacks and copies.
 */
export const generateOwnedRustCallables = (ir, { dynamic = false, transferredInputs = false, anchoredResults = false, receiverExports = false, callbackResultAnchors = false, hostCallbacks = true } = {}) => {
	const conversions = generateOwnedRustConversions(ir, { dynamic, transferredInputs, anchoredResults, receiverExports, callbackResultAnchors, hostCallbacks }), { c } = conversions;
	const anchors = Boolean(c.anchoredResults);
	const callbackAnchors = c.callbacks.some(item => item.anchor !== undefined);
	const receivers = c.functions.some(item => item.receiver === 0), wholeOwners = anchors || receivers;
	const nodes = new Map(conversions.types.map(node => [node.id, node]));
	const all = [...c.functions, ...c.callbacks, ...c.retains, ...c.copies ?? [], ...c.hostFieldCalls];
	const wrappedResult = item => wholeOwners && !item.retain && !item.copy && nodes.get(item.result).representation !== "copied";
	const returnType = item => wrappedResult(item) ? `Value<${nodes.get(item.result).hostName}>` : nodes.get(item.result).hostName;
	const raw = [], helpers = [], traits = [], publicCalls = [], nativeEntries = [], checks = [];
	const declarations = new Map(ir.declarations.map(d => [d.id, d]));
	const editor = (item, offset) => {
		const declaration = declarations.get(item.id);
		if(!declaration) return null;
		const names = rustNames(declaration, reserved);
		if(!names) return null;
		if(names.length !== item.parameters.length) throw new TypeError("Rust parameter count differs for " + item.id);
		if(offset && item.receiver === 0) names[0] = "self";
		const lines = editorOverview(ir, declaration, names);
		if(item.anchor !== undefined)
			lines.push("", "The result borrows from " + names[item.anchor] + ". Transferring that owner or closing its last handle invalidates the result."
				, "Use retain() before then to keep an independent handle.");
		if(item.transfers?.length)
			lines.push("", "Once Lean receives " + item.transfers.map(i => names[i]).join(" and ") + ", all handles sharing those owners close."
				, "If validation fails before the transfer, the original handles remain usable.");
		return { names, docs: lines.map(rustDoc) };
	};
	raw.push(...ownedRustRawRecords(nodes));
	if(hostCallbacks && callbackAnchors) traits.push(
		"mod owned_callback_reply_sealed {"
		, "    pub trait Sealed<T> {}"
		, "    impl<T> Sealed<T> for T {}"
		, "    impl<T: super::ValueType> Sealed<T> for super::Value<T> {}"
		, "}"
		, "#[doc(hidden)] pub trait OwnedCallbackReply<T>: Clone + owned_callback_reply_sealed::Sealed<T> { fn owned_reply(&self) -> Result<&T, Error>; }"
		, "impl<T: Clone> OwnedCallbackReply<T> for T { fn owned_reply(&self) -> Result<&T, Error> { Ok(self) } }"
		, "impl<T: ValueType> OwnedCallbackReply<T> for Value<T> { fn owned_reply(&self) -> Result<&T, Error> { self.get() } }"
	);
	const directBounds = new Map(), closureEntries = [];
	const usedNames = new Set([...c.functions, ...c.hostFieldCalls].map(f => f.cName.slice(c.prefix.length + 1)));
	for(const t of ir.types) if(t.name) usedNames.add(t.name);
	for(const n of nodes.values()) if(n.hostInput) usedNames.add(n.hostInput.name);
	const signature = (item, offset = 0, infer = false) => {
		const info = editor(item, offset);
		const name = i => info?.names[i] ?? "a" + i;
		const params = item.parameters.map(id => nodes.get(id));
		const host = params.map((_, index) => Boolean(c.hostArgument?.(item, index)));
		const wrapped = params.map((_, index) => wholeOwners && (item.anchor === index || item.transfers?.includes(index)));
		const slots = params.map((node, index) => ({ node, index })).slice(offset);
		const records = params.map((node, index) => item.hostRecordSlots?.some(s => s.index === index)
			? ownedRustRecordView({node, index, nodes, callbacks: c.callbacks}) : undefined);
		const generic = slots.flatMap(({ node, index }) => host[index]
			? [`F${index}: ${(infer ? directBounds.get(node.id) : null) ?? "OwnedCallback" + node.index}`]
			: records[index]?.generic ?? []);
		const input = (node, i) => wrapped[i] ? `Value<${node.hostName}>` : node.input;
		const type = (node, i, internal, check) => {
			if(records[i]) return check ? records[i].argType.replace(/^&mut /u, "&") : records[i].argType;
			if(host[i]) return (check ? "&" : "") + "F" + i;
			const borrow = item.transfers?.includes(i) && !check ? "&mut " : internal || !node.scalar ? "&" : "";
			return borrow + input(node, i);
		};
		const list = (internal, check) => slots.map(({node, index}) => {
			const param = internal ? (host[index] && !check ? "mut " : "") + "a" + index : name(index);
			return param + ": " + type(node, index, internal, check);
		}).join(", ");
		return { params, host, wrapped, records, info
			, generic: generic.length ? `<${generic.join(", ")}>` : ""
			, publicParams: list(false, false), privateParams: list(true, false)
			, checkParams: list(false, true), checkSlots: list(true, true)
			, arguments: slots.map(({ node, index }) => (!host[index] && node.scalar ? "&" : "") + name(index)).join(", ") };
	};
	all.forEach((item, index) => {
		const { params, host, records } = signature(item), result = nodes.get(item.result);
		const types = ["*mut c_void", ...params.flatMap((node, i) => [records[i] ? `*const OwnedRawHostRecord${node.index}` : host[i] ? `*const OwnedHost${node.index}` : `${node.leaf ? "" : "*const "}${node.raw}`, ...item.transfers?.includes(i) ? ["*mut *mut c_void"] : [], ...item.anchor === i ? ["*mut c_void"] : []]), `*mut ${result.raw}`, "*mut *mut c_void"];
		const names = ["session", ...params.flatMap((_, i) => [`a${i}`, ...item.transfers?.includes(i) || item.anchor === i ? [`a${i}_owner`] : []]), "out", "owner"];
		const arguments_ = names.join(", "), parameters = names.map((name, i) => `${name}: ${types[i]}`).join(", ");
		nativeEntries.push({ field: `call${index}`, symbol: item.cName, type: `unsafe extern "C" fn(${types.join(", ")}) -> u32` });
		if(dynamic) raw.push(`unsafe fn owned_native${index}(${parameters}) -> u32 {`
			, `    match owned_native_api() { Ok(api) => unsafe { (api.call${index})(${arguments_}) }, Err(_) => 7 }`, "}");
		else raw.push("unsafe extern \"C\" {", `    #[link_name = "${item.cName}"]`
			, `    fn owned_native${index}(${parameters}) -> u32;`, "}");
	});
	if(hostCallbacks) for(const callback of c.callbacks)
	{
		const node = nodes.get(callback.id), result = nodes.get(callback.result), i = node.index;
		const params = callback.parameters.slice(1).map(id => nodes.get(id));
		const automatic = ownedCallbackRecovery(c.native.model, node, id => id) !== null;
		const copyIndex = all.findIndex(item => (item.retain || item.copy) && item.id === result.id);
		const arguments_ = params.map((_, index) => `a${index}`).join(", ");
		const parameters = params.map((param, index) => `a${index}: ${param.hostName}`).join(", ");
		const borrowed = callback.anchor !== undefined;
		const replyType = borrowed ? "Self::Reply" : result.hostName;
		const bound = `FnMut(${params.map(param => param.hostName).join(", ")}) -> Result<${borrowed ? "R" : result.hostName}, Error>`;
		// An opaque OwnedCallback bound accepts wrappers and recovery values,
		// but Rust cannot derive the parameter type of |f, n| f.call(n) from it.
		if(automatic && !borrowed && params.some(p => c.callbacks.some(cb => cb.id === p.id)))
			directBounds.set(node.id, bound);
		const generic = borrowed ? `F: ${bound}, R: OwnedCallbackReply<${result.hostName}>` : `F: ${bound}`;
		traits.push("#[doc(hidden)]", `pub trait OwnedCallback${i} {`
			, ...borrowed ? [`    type Reply: OwnedCallbackReply<${result.hostName}>;`] : []
			, `    fn invoke(&mut self${parameters ? `, ${parameters}` : ""}) -> Result<${replyType}, Error>;`
			, `    fn closure(&self) -> Option<&${node.hostName}> { None }`
			, `    fn recovery(&self) -> Option<&${replyType}> { None }`
			, ...wholeOwners ? ["    fn validate(&self) -> Result<(), Error> { Ok(()) }"] : [], "}");
		if(automatic) traits.push(`impl<${generic}> OwnedCallback${i} for F {`
			, ...borrowed ? ["    type Reply = R;"] : []
			, `    fn invoke(&mut self${parameters ? `, ${parameters}` : ""}) -> Result<${replyType}, Error> { self(${arguments_}) }`, "}");
		traits.push(`impl<${generic}> OwnedCallback${i} for WithRecovery<F, ${borrowed ? "R" : result.hostName}> {`
			, ...borrowed ? ["    type Reply = R;"] : []
			, `    fn invoke(&mut self${parameters ? `, ${parameters}` : ""}) -> Result<${replyType}, Error> { (self.function)(${arguments_}) }`
			, `    fn recovery(&self) -> Option<&${replyType}> { Some(&self.recovery) }`, "}");
		// Native closures use the closure descriptor below. Raw host arguments
		// cannot supply an original whole-value anchor to the host-only invoke.
		const unavailable = `let _ = (${arguments_},); Err(Error::InvalidArgument)`;
		for(const receiver of [node.hostName, `&${node.hostName}`]) traits.push(`impl OwnedCallback${i} for ${receiver} {`
			, ...borrowed ? [`    type Reply = ${result.hostName};`] : []
			, `    fn invoke(&mut self${parameters ? `, ${parameters}` : ""}) -> Result<${replyType}, Error> { ${borrowed ? unavailable : `${wrappedResult(callback) ? "let value = " : ""}self.call(${params.map((param, index) => `${param.scalar ? "" : "&"}a${index}`).join(", ")})${wrappedResult(callback) ? "?; Ok(value.get()?.clone())" : ""}`} }`
			, `    fn closure(&self) -> Option<&${node.hostName}> { Some(self) }`, "}");
		if(wholeOwners) for(const receiver of [`Value<${node.hostName}>`, `&Value<${node.hostName}>`]) traits.push(`impl OwnedCallback${i} for ${receiver} {`
			, ...borrowed ? [`    type Reply = ${result.hostName};`] : []
			, `    fn invoke(&mut self${parameters ? `, ${parameters}` : ""}) -> Result<${replyType}, Error> { ${borrowed ? `self.get()?; ${unavailable}` : `${wrappedResult(callback) ? "let value = " : ""}self.get()?.call(${params.map((param, index) => `${param.scalar ? "" : "&"}a${index}`).join(", ")})${wrappedResult(callback) ? "?; Ok(value.get()?.clone())" : ""}`} }`
			, `    fn closure(&self) -> Option<&${node.hostName}> { self.get().ok() }`
			, "    fn validate(&self) -> Result<(), Error> { self.get().map(|_| ()) }", "}");
		raw.push("#[repr(C)]", `struct OwnedHost${i} {`
			, `    call: Option<unsafe extern "C" fn(${["*mut c_void", "*mut c_void", ...params.map(param => `${param.leaf ? "" : "*const "}${param.raw}`), `*mut ${result.raw}`, "*mut *mut c_void"].join(", ")}) -> u32>,`
			, `    context: *mut c_void, closure: *mut c_void, recovery: *const ${result.raw},`, "}");
		helpers.push(`struct OwnedContext${i}<'a, F> { function: std::cell::RefCell<&'a mut F>, call: &'a OwnedCall }`
			, `unsafe extern "C" fn owned_callback${i}<F: OwnedCallback${i}>(context: *mut c_void, session: *mut c_void${params.map((param, index) => `, a${index}: ${param.leaf ? "" : "*const "}${param.raw}`).join("")}, out: *mut ${result.raw}, owner: *mut *mut c_void) -> u32 {`
			, "    if context.is_null() { return 1; }"
			, `    let context = unsafe { &*(context as *const OwnedContext${i}<'_, F>) };`
			, "    if !context.call.failures.borrow().is_empty() { return 10; }"
			, "    let caught = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| -> Result<(), Error> {"
			, "        if context.call.state.require()? != session || out.is_null() || owner.is_null() || !unsafe { *owner }.is_null() { return Err(Error::InvalidArgument); }"
			, "        let frame = owned_runtime::BorrowFrame::new(&context.call.state)?;"
			, "        let mut borrowed = OwnedOutput::borrowed(Rc::clone(&context.call.state), Rc::clone(&frame.lease));"
			, "        let mut input_scope = OwnedScope::new(context.call.budget.borrow().clone());"
			, ...params.map((param, index) => `        let argument${index} = unsafe { owned_from${param.index}(${param.leaf ? `&a${index}` : `owned_read(a${index})?`}, 0, &mut input_scope, &mut borrowed)? };`)
			, "        context.call.budget.replace(input_scope.budget.clone());"
			, `        let reply = context.function.try_borrow_mut().map_err(|_| Error::CallOrder)?.invoke(${params.map((_, index) => `argument${index}`).join(", ")})?;`
			, ...borrowed ? ["        let reply = reply.owned_reply()?;"] : []
			, "        let mut reply_scope = OwnedScope::new(context.call.budget.borrow().clone());"
			, `        owned_check${result.index}(&reply, 0, &mut reply_scope.budget, &context.call.state)?;`
			, `        let view = owned_to${result.index}(&reply, &mut reply_scope, &context.call.state)?;`
			, `        let mut converted: ${result.raw} = Default::default(); let mut retained = NativeOwner::new();`
			, `        checked(unsafe { owned_native${copyIndex}(context.call.state.require()?, ${result.leaf ? "" : "&"}view, &mut converted, &mut retained.value) })?;`
			, "        context.call.budget.replace(reply_scope.budget.clone());"
			, "        unsafe { *out = converted; *owner = std::mem::replace(&mut retained.value, std::ptr::null_mut()); }"
			, "        Ok(())", "    }));", "    match caught {", "        Ok(Ok(())) => 0,"
			, "        Ok(Err(error)) => { context.call.failures.borrow_mut().push(OwnedFailure::Error(error)); 10 },"
			, "        Err(payload) => { context.call.failures.borrow_mut().push(OwnedFailure::Panic(payload)); 10 },", "    }", "}"
			, `fn owned_check_callback${i}<F: OwnedCallback${i}>(function: &F, budget: &mut OwnedBudget, state: &Rc<State>) -> Result<(), Error> {`
			, ...wholeOwners ? ["    function.validate()?;"] : []
			, `    if let Some(closure) = function.closure() { return owned_check${i}(closure, 0, budget, state); }`
			, `    budget.enter(0)?; budget.native(1, std::mem::size_of::<OwnedHost${i}>())?;`
			, ...automatic ? [] : ["    if function.recovery().is_none() { return Err(Error::InvalidArgument); }"]
			, `    if let Some(recovery) = function.recovery() { owned_check${result.index}(${borrowed ? "recovery.owned_reply()?" : "recovery"}, 0, budget, state)?; }`, "    Ok(())", "}");
	}
	all.forEach((item, index) => {
		const sig = signature(item), result = nodes.get(item.result);
		const moving = item.transfers ?? [];
		const rooted = conversions.trackRoots && item.anchor !== undefined;
		const validate = check => [
			"    let state = current_state()?;"
			, `    let ${sig.params.length ? "mut " : ""}budget = OwnedBudget::new();`
			, ...rooted && (!check || moving.length) ? [`    let root = a${item.anchor}.owned_root()?;`] : []
			, ...sig.wrapped.flatMap((wrapped, i) => wrapped ? [
				check && item.anchor === i ? `    a${i}.lease(&state)?;` : `    let owner${i} = a${i}.lease(&state)?;`
				, `    let a${i} = a${i}.get()?;`] : [])
			, ...sig.params.flatMap((param, i) => sig.records[i]?.check ?? [sig.host[i]
				? `    owned_check_callback${param.index}(${check ? "" : "&"}a${i}, &mut budget, &state)?;`
				: `    owned_check${param.index}(a${i}, 0, &mut budget, &state)?;`])
		];
		const collect = moving.length ? [
			`    let mut moves = OwnedInputTransfers::new(Rc::clone(&state), ${moving.length})?;`
			, ...moving.map((parameter, group) => wholeOwners ? `    moves.add(Rc::clone(&owner${parameter}), ${group})?;` : `    owned_move_leases${sig.params[parameter].index}(a${parameter}, 0, &mut moves, ${group})?;`)
		] : [];
		// A dry run never creates native snapshots, arms a move, or invokes a callback.
		if(sig.info && (c.functions.includes(item) || item.hostRecordSlots) && sig.params.length)
		{
			const name = item.cName.slice(c.prefix.length + 1);
			helpers.push(`pub(crate) fn owned_validate${index}${sig.generic}(${sig.checkSlots}) -> Result<(), Error> {`
				, ...validate(true), ...collect
				, ...rooted ? moving.map(i => `    if root.ptr_eq(&Rc::downgrade(&owner${i})) { return Err(Error::InvalidArgument); }`) : []
				, "    Ok(())", "}");
			checks.push(`    /// Check the inputs to [super::${name}] without calling Lean code for the operation or transferring ownership.`
				, "    /// A later call checks ownership again. A successful check does not keep a borrow alive."
				, `    pub fn ${name}${sig.generic}(${sig.checkParams}) -> Result<(), Error> {`
				, `        super::owned_values::owned_validate${index}(${sig.arguments})`, "    }");
		}
		helpers.push(`pub(crate) fn owned_invoke${index}${sig.generic}(${sig.privateParams}) -> Result<${returnType(item)}, Error> {`
			, ...validate(false)
			, "    let call = OwnedCall::new(Rc::clone(&state), budget.clone());"
			, `    let ${sig.params.length ? "mut " : ""}scope = OwnedScope::new(budget);`);
		sig.params.forEach((param, i) => {
			if(sig.records[i]) helpers.push(...sig.records[i].make);
			else if(!sig.host[i]) helpers.push(`    let view${i} = owned_to${param.index}(a${i}, &mut scope, &state)?;`);
			else
			{
				const callback = c.callbacks.find(item => item.id === param.id), result = nodes.get(callback.result);
				helpers.push(...ownedRustCallbackView({node: param, callback, result, suffix: i, argument: "a" + i, generic: "F" + i}));
			}
		});
		if(moving.length) helpers.push(...collect
			, ...wholeOwners ? [] : moving.flatMap((parameter, group) => {
				const node = sig.params[parameter], copyIndex = all.findIndex(root => (root.retain || root.copy) && root.id === node.id);
				if(copyIndex < 0) throw new TypeError(`Missing owned Rust input snapshot for ${node.id}`);
				return [`    let mut moved${parameter}: ${node.raw} = Default::default();`
					, `    checked(unsafe { owned_native${copyIndex}(state.require()?, ${node.leaf ? "" : "&"}view${parameter}, &mut moved${parameter}, moves.owner(${group})) })?;`];
			})
			, "    let session = state.require()?;");
		if(item.anchor !== undefined) helpers.push(`    let anchor = owner${item.anchor}.owner(&state)?;`);
		if(moving.length) helpers.push("    moves.arm()?;");
		helpers.push("    call.budget.replace(scope.budget.clone());"
			, `    let mut raw: ${result.raw} = Default::default(); let mut output = OwnedOutput::new(Rc::clone(&state));`
			, ...item.anchor !== undefined ? ["    output.anchored_result = true;"] : []
			, `    let status = unsafe { owned_native${index}(${moving.length ? "session" : "state.require()?"}${sig.params.map((param, i) => moving.includes(i) ? `, ${param.leaf ? "" : "&"}${wholeOwners ? "view" : "moved"}${i}, moves.owner(${moving.indexOf(i)})` : `, ${!sig.records[i] && (sig.host[i] || !param.leaf) ? "&" : ""}view${i}${item.anchor === i ? ", anchor" : ""}`).join("")}, &mut raw, &mut output.owner.value) };`
			, ...moving.length ? ["    moves.finish();"] : []
			, "    call.finish(status)?;", "    let mut result_scope = OwnedScope::new(call.budget.into_inner());"
			, ...wrappedResult(item) ? [`    let value = unsafe { owned_from${result.index}(&raw, 0, &mut result_scope, &mut output)? };`
				, rooted ? "    owned_checkpoint()?; Value::from_anchored(root, output.hold()?, value)" : "    owned_checkpoint()?; Value::from_owned(output.hold()?, value)"] : [`    unsafe { owned_from${result.index}(&raw, 0, &mut result_scope, &mut output) }`], "}");
		if(c.functions.includes(item) || item.hostRecordSlots) publicCalls.push(...sig.info?.docs ?? [], `pub fn ${item.cName.slice(c.prefix.length + 1)}${sig.generic}(${sig.publicParams}) -> Result<${returnType(item)}, Error> {`
			, `    owned_values::owned_invoke${index}(${sig.arguments})`, "}");
		if(c.functions.includes(item) && sig.params.some((p,i) => sig.host[i] && directBounds.has(p.id)))
		{
			const original = item.cName.slice(c.prefix.length + 1), inferred = signature(item, 0, true);
			let name = original + "_with";
			while(usedNames.has(name)) name += "_closure";
			usedNames.add(name);
			closureEntries.push({declaration: item.id, original, name});
			publicCalls.push(...sig.info?.docs ?? [], "/// Accepts a Rust closure and infers the type of its incoming Lean function."
				, `pub fn ${name}${inferred.generic}(${inferred.publicParams}) -> Result<${returnType(item)}, Error> {`
				, `    owned_values::owned_invoke${index}(${inferred.arguments})`, "}");
		}
	});
	for(const node of nodes.values()) if(node.identity)
	{
		const retained = all.findIndex(item => item.retain && item.id === node.id);
		publicCalls.push(`impl Resource<${node.identityTag}> {`
			, `    pub fn retain(&self) -> Result<${node.hostName}, Error> { owned_values::owned_invoke${retained}(self) }`);
		const index = all.findIndex(item => c.callbacks.includes(item) && item.id === node.id);
		if(index !== -1)
		{
			const sig = signature(all[index], 1);
			publicCalls.push(`    pub fn call${sig.generic}(&self${sig.publicParams ? `, ${sig.publicParams}` : ""}) -> Result<${returnType(all[index])}, Error> {`
				, `        owned_values::owned_invoke${index}(self${sig.arguments ? `, ${sig.arguments}` : ""})`, "    }");
		}
		publicCalls.push("}");
		if(anchors || c.callbackArgumentViews)
		{
			const parameters = `session: *mut c_void, left: *mut c_void, right: *mut c_void, out: *mut bool`;
			nativeEntries.push({ field: `equal${node.index}`, symbol: `${node.cName}_equal`, type: 'unsafe extern "C" fn(*mut c_void, *mut c_void, *mut c_void, *mut bool) -> u32' });
			if(dynamic) raw.push(`unsafe fn owned_equal_native${node.index}(${parameters}) -> u32 {`
				, `    match owned_native_api() { Ok(api) => unsafe { (api.equal${node.index})(session, left, right, out) }, Err(_) => 7 }`, "}");
			else raw.push("unsafe extern \"C\" {", `    #[link_name = "${node.cName}_equal"] fn owned_equal_native${node.index}(${parameters}) -> u32;`, "}");
			helpers.push(`pub(crate) fn owned_equal${node.index}(left: &${node.hostName}, right: &${node.hostName}) -> Result<bool, Error> {`
				, "    let state = current_state()?; let mut equal = false;"
				, `    checked(unsafe { owned_equal_native${node.index}(state.require()?, left.raw(&state)?, right.raw(&state)?, &mut equal) })?;`
				, "    Ok(equal)", "}");
			publicCalls.push(`impl Resource<${node.identityTag}> {`
				, `    pub fn same_identity(&self, other: &Self) -> Result<bool, Error> { owned_values::owned_equal${node.index}(self, other) }`, "}");
			if(anchors) publicCalls.push(`impl PartialEq for Resource<${node.identityTag}> {`
				, "    fn eq(&self, other: &Self) -> bool { self.same_identity(other).unwrap_or(false) }", "}");
		}
		if(wholeOwners && index !== -1)
		{
			const sig = signature(all[index], 1);
			publicCalls.push(`impl Value<${node.hostName}> {`
				, `    pub fn call${sig.generic}(&self${sig.publicParams ? `, ${sig.publicParams}` : ""}) -> Result<${returnType(all[index])}, Error> {`
				, `        self.get()?.call(${sig.params.slice(1).map((_, i) => `a${i + 1}`).join(", ")})`, "    }", "}");
		}
	}
	for(const item of [...c.functions, ...c.hostFieldCalls].filter(item => item.receiver === 0))
	{
		const sig = signature(item, 1), node = sig.params[0];
		const name = item.cName.slice(c.prefix.length + 1), moving = item.transfers?.includes(0);
		if(["close", "is_closed", "get", "retain", "try_equal", "same_identity", "lease", "from_owned", "raw", "transfer_lease", "call", "owned_root", "from_anchored"].includes(name))
			throw new TypeError(`Owned Rust receiver member is reserved: ${name}`);
		const owners = [{ type: `Value<${node.hostName}>`, wrapped: true }];
		if(node.identity && !sig.wrapped[0]) owners.push({ type: `Resource<${node.identityTag}>`, wrapped: false });
		for(const owner of owners)
		{
			const argument = owner.wrapped && !sig.wrapped[0] ? "self.get()?" : "self";
			publicCalls.push(`impl ${owner.type} {`, ...sig.info?.docs.map(line => "    " + line) ?? []
				, `    pub fn ${name}${sig.generic}(&${moving ? "mut " : ""}self${sig.publicParams ? `, ${sig.publicParams}` : ""}) -> Result<${returnType(item)}, Error> {`
				, `        owned_values::owned_invoke${all.indexOf(item)}(${argument}${sig.arguments ? ", " + sig.arguments : ""})`, "    }", "}");
		}
	}
	if(wholeOwners)
	{
		const copies = ownedRustValueCopies(conversions, all);
		publicCalls.push(...copies.publicCalls); helpers.push(...copies.helpers);
	}
	const apiSource = [conversions.valuesSource
		, ...hostCallbacks && c.callbacks.length ? ["/// A typed failure-path value for Lean cleanup, never a successful callback reply."
			, "pub struct WithRecovery<F, R> { function: F, recovery: R }"
			, "pub fn with_recovery<F, R>(function: F, recovery: R) -> WithRecovery<F, R> { WithRecovery { function, recovery } }"] : []
		, ...traits, ...publicCalls
		, ...checks.length ? ["/// Check inputs without transferring ownership.", "pub mod checked {", "    use super::*;", ...checks, "}"] : []
		, ""].join("\n");
	return { ...conversions, apiSource, nativeEntries, closureEntries
		, source: [conversions.source, support, ...c.functions.some(item => item.transfers?.length) ? [wholeOwners ? ownedRustAnchoredTransfers : ownedRustInputTransfers(conversions)] : [], ...raw, ...helpers, ""].join("\n") };
};
