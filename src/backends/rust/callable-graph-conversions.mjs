/**
 * Panic-contained Rust callbacks and generation-checked native closure leases.
 *
 * @file
 */
const support = String.raw`
enum CallbackFailure { Error(Error), Panic(Box<dyn std::any::Any + Send>) }
struct CallbackState {
    scope: std::cell::RefCell<GraphScope>,
    failure: std::cell::RefCell<Option<CallbackFailure>>,
    runtime: &'static GraphNative,
}
impl CallbackState {
    fn finish(&self) -> Result<(), Error> {
        let failure = self.failure.borrow_mut().take();
        match failure {
            None => Ok(()),
            Some(CallbackFailure::Error(error)) => Err(error),
            Some(CallbackFailure::Panic(payload)) => std::panic::resume_unwind(payload),
        }
    }
}
pub(super) struct Lease {
    token: std::cell::Cell<u64>,
    invoke: *const (),
    dispose: unsafe extern "C" fn(u64),
    process: u32,
    thread: std::thread::ThreadId,
    active: std::cell::Cell<usize>,
    closed: std::cell::Cell<bool>,
    marker: std::marker::PhantomData<std::rc::Rc<()>>,
}
impl Lease {
    fn new(invoke: *const (), dispose: unsafe extern "C" fn(u64)) -> Self {
        Self { token: std::cell::Cell::new(0), invoke, dispose,
            process: std::process::id(), thread: std::thread::current().id(),
            active: std::cell::Cell::new(0), closed: std::cell::Cell::new(false),
            marker: std::marker::PhantomData }
    }
    fn check_thread(&self) -> Result<(), Error> {
        if self.process != std::process::id() { return Err(Error::Load("Start a fresh process after fork to use Lean".into())); }
        if self.thread != std::thread::current().id() { return Err(Error::WrongThread); }
        Ok(())
    }
    fn release(&self) {
        let token = self.token.replace(0);
        if token != 0 { unsafe { (self.dispose)(token) }; }
    }
    pub(super) fn close(&self) -> Result<(), Error> {
        self.check_thread()?;
        self.closed.set(true);
        if self.active.get() == 0 { self.release(); }
        Ok(())
    }
    pub(super) fn is_closed(&self) -> bool { self.closed.get() }
    fn enter(&self) -> Result<CallGuard<'_>, Error> {
        self.check_thread()?;
        if self.closed.get() { return Err(Error::Closed); }
        if self.token.get() == 0 { return Err(Error::InvalidNative); }
        self.active.set(self.active.get().checked_add(1).ok_or(Error::Limit)?);
        Ok(CallGuard(self))
    }
}
impl Drop for Lease {
    fn drop(&mut self) {
        if self.process == std::process::id() { self.release(); }
    }
}
struct CallGuard<'a>(&'a Lease);
impl Drop for CallGuard<'_> {
    fn drop(&mut self) {
        self.0.active.set(self.0.active.get() - 1);
        if self.0.closed.get() && self.0.active.get() == 0 { self.0.release(); }
    }
}
fn copied<T>(result: Result<T, GraphError>, runtime: &GraphNative) -> Result<T, Error> {
    graph_finish(result, Some(&runtime.lifecycle)).map_err(graph_error)
}
fn callable_status(status: u32, runtime: &GraphNative) -> Result<(), Error> {
    if status == 6 { return Err(Error::Native { code: 6, message: "Host callback failed or its borrow expired".into() }); }
    if status == 10 { return Err(Error::Native { code: 1, message: "Host callback result failed its Lean constructor".into() }); }
    copied(graph_status(status), runtime)
}
`;

const location = String.raw`
fn rejected_closure(runtime: &GraphNative, arity: usize) -> Option<checked::CheckError> {
    use checked::{CheckError, PathPart};
    let mut argument = 0;
    // The adapter owns this diagnostic until the next call on this thread.
    let raw = unsafe { (runtime.location)(&mut argument) };
    if raw.is_null() { return None; }
    let invalid = Some(CheckError::Bridge(Error::InvalidNative));
    let argument = argument as usize;
    if argument >= arity { return invalid; }
    let Ok(mut text) = unsafe { std::ffi::CStr::from_ptr(raw) }.to_str() else { return invalid; };
    if text.len() > 16384 { return invalid; }
    let mut path = Vec::new();
    while !text.is_empty() {
        if let Some(rest) = text.strip_prefix('?') {
            path.push(PathPart::Field("value".into()));
            text = rest;
        } else if let Some(rest) = text.strip_prefix('[') {
            let Some((digits, tail)) = rest.split_once(']') else { return invalid; };
            if !digits.bytes().all(|b| b.is_ascii_digit()) { return invalid; }
            let Ok(index) = digits.parse() else { return invalid; };
            path.push(PathPart::Index(index));
            text = tail;
        } else if let Some(rest) = text.strip_prefix('.') {
            let end = rest.find(['.', '?', '[', ']']).unwrap_or(rest.len());
            if end == 0 { return invalid; }
            let field = &rest[..end];
            if field.bytes().all(|b| b.is_ascii_digit()) {
                let Ok(index) = field.parse() else { return invalid; };
                path.push(PathPart::Index(index));
            } else { path.push(PathPart::Field(field.into())); }
            text = &rest[end..];
        } else { return invalid; }
    }
    Some(CheckError::Rejected { code: "validation.closure.argument".into(), argument, path, bound: None })
}
`;

const rejection = (site, argument) => `checked::CheckError::Rejected {
            code: "validation.callback.${site}".into(), argument: ${argument},
            path: vec![checked::PathPart::Field("${site}".into())], bound: None,
        }`;

const trampoline = (callback, track) => {
	const { index, parameters, result } = callback, host = callback.direction === "host";
	const signature = `unsafe extern "C" fn(*mut std::ffi::c_void, ${[...parameters.map(node => `*const ${node.raw}`), `*mut ${result.raw}`].join(", ")}) -> u32`;
	return `#[repr(C)]
	struct Callback${index} { call: ${signature}, context: *mut std::ffi::c_void${host ? `, recovery: *const ${result.raw}` : ""} }
struct Context${index}<'a> {
${track ? "    argument: usize, last: &'a std::cell::Cell<usize>,\n" : ""}\
    function: std::cell::RefCell<&'a mut (dyn FnMut(${parameters.map(node=>node.publicType).join(', ')}) -> Result<${result.publicType}, Error> + 'a)>,
    state: &'a CallbackState,
}
unsafe extern "C" fn callback${index}(${['context: *mut std::ffi::c_void',...parameters.map((node,i)=>`arg${i}: *const ${node.raw}`),`output: *mut ${result.raw}`].join(', ')}) -> u32 {
    let context = unsafe { &*context.cast::<Context${index}<'_>>() };
    if context.state.failure.borrow().is_some() { return 6; }
${track ? "    context.last.set(context.argument);\n" : ""}\
    let caught = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| -> Result<(), Error> {
${parameters.map((node,i)=>`        let value${i} = copied((|| unsafe { graph_from${node.index}(graph_read(arg${i})?, 0, true, true, &mut context.state.scope.borrow_mut()) })(), context.state.runtime)?;`).join('\n')}
        let value = (context.function.try_borrow_mut().map_err(|_| Error::CallbackReentry)?)(${parameters.map((_,i)=>`value${i}`).join(', ')})?;
        let mut scope = context.state.scope.borrow_mut();
        graph_check${result.index}(&value, 0, true, &mut scope.budget).map_err(graph_error)?;
        let converted = graph_to${result.index}(&value, &mut scope).map_err(graph_error)?;
        // All owned callback results remain alive until C finishes its copy.
        scope.one(value).map_err(graph_error)?;
        if output.is_null() { return copied(Err(GraphError::InvalidNative), context.state.runtime); }
        unsafe { output.write(converted) };
        Ok(())
    }));
    // Move the first failure into Rust-owned state, without inspecting or dropping
    // arbitrary panic payloads while a C frame is on the stack.
    match caught {
        Ok(Ok(())) => 0,
        Ok(Err(error)) => { *context.state.failure.borrow_mut() = Some(CallbackFailure::Error(error)); 6 },
        Err(payload) => { *context.state.failure.borrow_mut() = Some(CallbackFailure::Panic(payload)); 6 },
    }
}
`;
};

const call = (name, parameters, result, symbol, { lease = false, recovery, locations, index }) => {
	const callable = value => Boolean(value.signature), callbacks = parameters.some(callable);
	const host = node => node.direction === "host";
	const diagnose = lease ? locations : recovery && parameters.some(host);
	const slot = diagnose ? [ "issue: Option<&mut Option<checked::CheckError>>" ] : [];
	const scope = callbacks ? "&mut state.scope.borrow_mut()" : "&mut scope";
	const argument = (node, i) => node.aggregate ? `arg${i}` : `&arg${i}`;
	const preflight = (node, i) => !callable(node)
		? `    graph_check${node.index}(${argument(node, i)}, 0, true, &mut budget).map_err(graph_error)?;`
		: node.direction === "host"
			? `    graph_check${node.result.index}(&arg${i}.recovery, 0, true, &mut budget).map_err(graph_error)?;`
			: "";
	const callbackInput = (node, i) => {
		const callableValue = node.direction === "host" ? `arg${i}.function` : `arg${i}`;
		const recovery = node.direction === "host" ? `
    let recovery${i} = {
        let mut scope = state.scope.borrow_mut();
        graph_to${node.result.index}(&arg${i}.recovery, &mut scope).map_err(graph_error)?
    };` : "";
		return `    let context${i} = Context${node.index} { ${diagnose && host(node) ? `argument: ${i}, last: &last, ` : ""}function: std::cell::RefCell::new(&mut ${callableValue}), state: &state };${recovery}
    let input${i} = Callback${node.index} { call: callback${node.index}, context: (&context${i} as *const Context${node.index}<'_>).cast_mut().cast()${node.direction === "host" ? `, recovery: &recovery${i}` : ""} };`;
	};
	const fallback = render => parameters.map((node, i) => host(node) ? render(node, i) : "").filter(Boolean).join("\n");
	const probe = diagnose && !lease ? `pub(super) fn probe${index}(${parameters.map((node, i) => `arg${i}: ${callable(node) ? "&" : ""}${node.inputType}`).join(", ")}) -> Result<(), checked::CheckError> {
    let mut budget = GraphBudget::new();
${parameters.map(preflight).filter(Boolean).join('\n')}
    let runtime = graph_runtime()?;
    callable_status(unsafe { (runtime.lifecycle.initialize)() }, runtime)?;
    let mut scope = GraphScope::new(budget);
${fallback((node, i) => `    let value = graph_to${node.result.index}(&arg${i}.recovery, &mut scope).map_err(graph_error)?;
    let status = unsafe { (runtime.validate${node.index})(&value) };
    if status == 10 { return Err(${rejection("recovery", i)}); }
    callable_status(status, runtime)?;`)}
    Ok(())
}
` : "";
	const report = !diagnose ? "" : lease ? `    if let Some(issue) = issue {
        if status == 1 { *issue = rejected_closure(runtime, ${parameters.length}); }
    }
` : `    if let Some(issue) = issue {
        if status == 10 {
            *issue = Some(${rejection("result", "last.get()")});
        } else if status == 1 {
${fallback((node, i) => `            if issue.is_none() && unsafe { (runtime.validate${node.index})(&recovery${i}) } == 10 {
                *issue = Some(${rejection("recovery", i)});
            }`)}
        }
    }
`;
	return `${probe}pub(super) fn ${name}(${[...lease ? ["lease: &Lease"] : [], ...parameters.map((node, i) => `${callable(node) ? "mut " : ""}arg${i}: ${node.inputType}`), ...slot].join(", ")}) -> Result<${result.publicType}, Error> {
${diagnose && !lease ? "    let last = std::cell::Cell::new(0);\n" : ""}\
    ${lease?'let _guard = lease.enter()?;':''}
	    let ${parameters.some(node => !callable(node) || node.direction === "host") ? 'mut ' : ''}budget = GraphBudget::new();
${parameters.map(preflight).filter(Boolean).join('\n')}
    let runtime = graph_runtime()?;
    callable_status(unsafe { (runtime.lifecycle.initialize)() }, runtime)?;
    ${callbacks?'let state = CallbackState { scope: std::cell::RefCell::new(GraphScope::new(budget)), failure: std::cell::RefCell::new(None), runtime };':'let mut scope = GraphScope::new(budget);'}
${parameters.map((node,i)=>callable(node) ? callbackInput(node, i) : `    let input${i} = graph_to${node.index}(${argument(node,i)}, ${scope}).map_err(graph_error)?;`).join('\n')}
    ${callable(result)?`let mut output = Lease::new(runtime.owned${result.index} as *const (), runtime.dispose${result.index});`:`let mut output = GraphOutput { value: ${result.raw}::default(), clear: graph_clear${result.index} };`}
    ${lease?`let invoke: ${symbol} = unsafe { std::mem::transmute(lease.invoke) };`:''}
    let status = unsafe { ${lease?'invoke':`(runtime.${symbol})`}(${[...lease?['lease.token.get()']:[],...parameters.map((_,i)=>`&input${i}`),callable(result)?'output.token.get_mut()':'&mut output.value'].join(', ')}) };
    ${callbacks?'state.finish()?;':''}
${report}    callable_status(status, runtime)?;
    ${callable(result)?`if output.token.get() == 0 { return copied(Err(GraphError::InvalidNative), runtime); }
    graph_checkpoint().map_err(graph_error)?;
    Ok(LeanClosure { inner: output, marker: std::marker::PhantomData })`:`let result = copied(unsafe { graph_from${result.index}(&output.value, 0, true, true, ${scope}) }, runtime);
    result`}
}
`;
};

/**
 * Render private typed callbacks, public export calls and owned invocations.
 *
 * @param model - Checked Rust graph and callable signatures.
 */
export const rustCallableGraphNative = model => support
	+ (model.locations ? location : "")
	+ [...model.callbacks.values()].map(cb => trampoline(cb, model.recovery && cb.direction === "host")).join("\n")
	+ model.functions.map(fn => call(`call${fn.index}`, fn.parameters.map(site => site.value), fn.result, `call${fn.index}`, { recovery: model.recovery, index: fn.index })).join("\n")
	+ model.closureSignatures.map(callback => call(`invoke${callback.index}`, callback.parameters, callback.result, callback.native, { lease: true, locations: model.locations })).join("\n");
