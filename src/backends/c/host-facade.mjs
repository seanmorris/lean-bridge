/** @file Generate the public typed C binding and adapt its named members to compiled Lean. */
import {cIdentifier} from "./generate.mjs";
import {hostDeclarationName} from "../../abi/host-member-names.mjs";
import {cHostCodecs} from "./host-codecs.mjs";
import {cHostRecords} from "./host-records.mjs";
import {cHostWorkers} from "./host-worker-api.mjs";
import {cComment,hostSlots} from "./editor.mjs";
import {editorOverview} from "../../binding-ir/editor-docs.mjs";
import {hostExportSummary} from "../../analyze/host-export-model.mjs";

const hostEntryHelp = (api, prefix, defs) => {
	const bySource = new Map(api?.declarations.map(d => [d.source.declaration, d]));
	return (entry, apply = false) => {
		if(!api) return null;
		const d = bySource.get(entry.declaration);
		if(!d || d.name !== entry.name || d.receiver || d.parameters.length !== entry.parameters.length
			|| d.parameters.some((p, i) => p.name !== entry.parameters[i].name))
			throw new TypeError("C host signature differs from the public declaration: " + entry.declaration);
		const reserved = ["binding", "diag", "value", "failure", "fn"];
		if(apply)
		{
			const type = api.types.find(t => t.id === d.result.type.id);
			if(type?.callable?.parameters.length !== 1) throw new TypeError("Missing C host closure: " + d.name);
			defs.push(cComment(["Call the function returned by " + prefix + d.name + " on its binding thread."
				, "Closing the binding or dropping an alias makes this handle stale."]));
			return hostSlots(prefix.slice(0, -1), type.callable.parameters, reserved);
		}
		const names = hostSlots(prefix.slice(0, -1), d.parameters, reserved);
		const lines = editorOverview(api, d, names);
		if(d.documentation.summary === hostExportSummary(entry)) lines.shift();
		lines.push("Lean: " + entry.declaration + ".", "Call on the main thread. Start with zeroed outputs and diagnostics.");
		if(entry.delivery)
		{
			if(entry.delivery === "async-iterator") lines.push("Use _pull to request one item at a time.");
			lines.push("Check _poll for readiness, then use _take. Closing the binding cancels outstanding work.");
			if(entry.parameters.some(p => p.type.kind === "io-callback"))
				lines.push("The task keeps its own callback reference. Check _take for callback failures.");
		}
		for(const [i, param] of entry.parameters.entries())
			if(["named", "host-record"].includes(param.type.kind))
				lines.push("You keep " + names[i] + "." + (entry.delivery ? " A successful start keeps its own reference." : ""));
		if(entry.result.kind === "io-closure")
			lines.push("Use " + prefix + d.name + "_call to invoke the function and " + prefix + d.name + "_drop to release it.");
		if(entry.result.kind === "named" || entry.result.kind === "host-record")
			lines.push("Drop the returned handle after its last use.");
		if(entry.result.constructor === "result") lines.push("A returned Except is a value, not a failed call.");
		lines.push("Clear the diagnostic before reusing it.");
		defs.push(cComment(lines));
		return names;
	};
};

/**
 * The application sees ordinary C member function pointers, typed references
 * and structured errors. Only this generated file knows private operation slots.
 *
 * @param o - Checked C package coordinate, native kernel and authenticated host imports.
 */
export const cHostFacade=o=>{
	const {ir,entries,model,identity,prefix}=o;
	const factories=entries.map((e,i)=>({e,i})).filter(({e})=>e.result?.kind==="io-closure"),closures=factories.length>0;
	const p=cIdentifier(o.name)+"_",guard="LB_C_PUBLIC_"+identity.toUpperCase(),defs=[],code=[],symbols=[];
	const used=new Set(),reserve=n=>{if(used.has(n)) throw new TypeError("C host public name collision: "+n);used.add(n);return n;};
	const names=["binding","hosts","status","diagnostic","view","buffer","integer","integer_view"];
	names.forEach(reserve);
	{
		defs.push("typedef struct { uint64_t _private[2]; } "+p+"binding;",
			"typedef enum { "+["OK","INVALID","STALE","LIMIT","UNAVAILABLE","IO_ERROR","DECLARED_ERROR","HOST_ERROR","BUSY",...o.workerWire?["PENDING","END","IDLE","CANCELLED","CALLBACK_ERROR","CALLBACK_CLOSED","TASK_IO_ERROR","STEP_ERROR","STEP_IO_ERROR"]:[]].map(x=>p+x).join(", ")+" } "+p+"status;",
			"typedef struct { const uint8_t *data; size_t len; } "+p+"view;",
			"typedef struct { uint8_t *data; size_t len; } "+p+"buffer;",
			"typedef struct { const uint64_t *data; size_t len; bool negative; } "+p+"integer_view;",
			"typedef struct { uint64_t *data; size_t len; bool negative; } "+p+"integer;",
			"typedef struct { uint32_t host_code; "+p+"buffer message; "+(o.workerWire?"void *payload; void (*dispose_payload)(void *); ":"")+"} "+p+"diagnostic;");
	}
	const help=hostEntryHelp(o.api,p,defs);
	const add=(suffix,ret,args,body,publicArgs=args)=>{
		reserve(suffix);const n=p+suffix,decl=ret+" "+n+"("+args+")"; defs.push(ret+" "+n+"("+publicArgs+");");symbols.push(n);
		code.push('__attribute__((visibility("default"))) '+decl+" {\n"+body+"\n}");
	};
	add("diagnostic_clear","void",p+"diagnostic *d",o.workerWire?"if(d){"+p+"diagnostic v=*d;*d=("+p+"diagnostic){0};free(v.message.data);if(v.dispose_payload)v.dispose_payload(v.payload);}":"if(d) { free(d->message.data); *d=("+p+"diagnostic){0}; }");
	for(const x of ["buffer","integer"]) add(x+"_clear","void",p+x+" *v","if(v) { free(v->data); *v=("+p+x+"){0}; }");
	const {scalar,byRef}=cHostCodecs(ir,model.kinds,p,defs);
	model.kinds.forEach((k,i)=>{
		const label=reserve(cIdentifier(k.name)),type=p+label,tag="lb_c_host_type_"+k.key,check=JSON.stringify(k.key);
		defs.push("#ifndef "+tag.toUpperCase(),"#define "+tag.toUpperCase(),"typedef struct { uint64_t _private[2]; } "+tag+";","#endif","typedef "+tag+" "+type+";");
		const v=scalar(i),fresh=v.empty("*out");
		add(label+"_adopt",p+"status","void *data, void (*dispose)(void *), "+type+" *out",
			`if(!out || !${fresh}) return ${p}INVALID; lb_cr_ref r={0}; int c=LB_CR(adopt)(${check},data,(lb_cr_fn)dispose,dispose?lb_dispose:NULL,&r);
    if(!c) *out=(${type}){{r.domain,r.ticket}}; return lb_status(c);`);
		add(label+"_data",p+"status",type+" ref, void **data","return lb_status(LB_CR(get)("+check+","+v.raw("ref")+",data));");
		add(label+"_clone",p+"status",type+" ref, "+type+" *out",`if(!out || !${fresh}) return ${p}INVALID; lb_cr_ref r={0}; int c=LB_CR(clone)(${check},${v.raw("ref")},&r); if(!c) *out=(${type}){{r.domain,r.ticket}}; return lb_status(c);`);
		add(label+"_drop",p+"status",type+" *ref",`if(!ref) return ${p}INVALID; lb_cr_ref r=${v.raw("*ref")}; int c=LB_CR(drop)(${check},&r); if(!c) *ref=(${type}){0}; return lb_status(c);`);
		add(label+"_same",p+"status",type+" a, "+type+" b, bool *equal",`if(!equal) return ${p}INVALID; int eq=0,c=LB_CR(same)(${check},${v.raw("a")},${v.raw("b")},&eq); if(!c) *equal=eq!=0; return lb_status(c);`);
	});
	const records=cHostRecords({entries,p,byRef,defs,code,reserve,add,api: o.api});
	const site=(t,n)=>records.get(t.declaration)??byRef(t,n);
	const fields=[],cases=[],labels=new Set();
	for(const [i,m] of model.members.entries())
	{
		const d=ir.declarations.find(e=>e.id===m.id), label=cIdentifier(model.kinds[m.owner].name)+"_"+cIdentifier(hostDeclarationName(d));
		if(labels.has(label)) throw new TypeError("C host member collision: "+label);labels.add(label);
		const args=m.args.map(scalar),result=scalar(m.result),hasResult=m.result!=="unit";
		const slots=o.api && hostSlots(p.slice(0,-1),[...d.receiver?[{name: "receiver"}]:[],...d.parameters],["context"]);
		if(slots)
		{
			const lines=editorOverview(ir,d,slots);
			lines.push("Return zero on success or an application error code on failure.");
			for(const [j,v] of args.entries())
				if(v.nominal) lines.push(m.inputOwnership[j]==="borrow"?"Borrow "+slots[j]+" for this call.":"You own "+slots[j]+". Drop it when finished.");
			if(m.anchor!==null) lines.push("Borrow the result from "+slots[m.anchor]+".");
			fields.push(cComment(lines));
		}
		fields.push("    uint32_t (*"+label+")("+["void *context",...args.map((v,j)=>v.arg+" "+(slots?.[j]??"a"+j)),...hasResult?[result.type+" *out"]:[]].join(", ")+");");
		const bad=()=>"goto done;",ownedInput=args.map((a,j)=>a.nominal && m.inputOwnership[j]!=="borrow");
		const cleanup=args.flatMap((a,j)=>a.nominal?[(ownedInput[j]?"if(!called) ":"")+a.clear("a"+j)]:[]);
		cases.push(`case ${i}: {
    if(n!=${args.length}) return 2;
    int rc=2; bool called=false; size_t budget=0; uint32_t err=0;
    ${args.map((v,j)=>v.arg+" a"+j+"={0};").join(" ")}
    ${hasResult?result.type+" result={0};":""}
    ${args.map((a,j)=>a.nominal?`{ lb_cr_ref borrowed={0},own={0}; if(LB_CR(lift)(${a.key},w[${3*j}],&borrowed) || LB_CR(clone)(${a.key},borrowed,&own)) goto done_${i}; a${j}=(${a.type}){{own.domain,own.ticket}}; }`:a.unpack("a"+j,"w+"+3*j,bad,{borrowed: true})).join("\n    ")}
    called=true; err=s->methods.${label}(${["s->context",...args.map((_,j)=>"a"+j),...hasResult?["&result"]:[]].join(",")});
    ${result.dyn?"scope->buffer=result.data;":""}
    ${o.cpp || o.wit?"if(err==UINT32_MAX) goto done_"+i+";\n    ":""}if(err) { *fault=err; rc=1; goto done_${i}; }
    ${result.nominal?`{ lb_cr_ref own={0}; if(LB_CR(clone)(${result.key},${result.raw("result")},&own)) goto done_${i}; scope->key=${result.key}; scope->temp=own; out[0]=own.ticket; }`
		:hasResult?result.pack("result","out",()=>("goto done_"+i+";")):"out[0]=0;"}
    rc=0;
done_${i}:
    ${result.nominal && (o.cpp || o.wit || m.resultOwnership!=="borrow")?result.clear("result"):""}
    ${cleanup.join(" ")} (void)called; (void)budget; return rc;
}`);
	}
	if(!fields.length) throw new TypeError("C host requires members");
	defs.push("typedef struct {\n"+fields.join("\n")+"\n} "+p+"hosts;");
	const binding=p+"binding",br=v=>"(lb_cr_ref){("+v+")._private[0],("+v+")._private[1]}";
	add("with_hosts",p+"status","const "+p+"hosts *methods, void *context, "+binding+" *out",
		`if(!methods || !out || out->_private[0] || out->_private[1] || ${[...labels].map(n=>"!methods->"+n).join(" || ")}) return ${p}INVALID;
    lb_app *app=calloc(1,sizeof *app); if(!app) return ${p}LIMIT; app->methods=*methods; app->context=context;
    lb_cr_ref r={0}; int c=LB_CR(binding)(lb_component_key,app,(lb_cr_fn)free,lb_dispose,&r);
    if(c) { free(app); return lb_status(c); }
    lb_scope scope={.binding=r,.app=app}; uint64_t words[4]={0}; uint8_t tags[65]={0}; uint32_t fault=0;
    int rc=${prefix}_call((uintptr_t)&scope,lb_dispatch,-2,NULL,0,words,tags,&fault);
    if(rc) { LB_CR(binding_drop)(lb_component_key,&r); return lb_native(rc); }
    *out=(${binding}){{r.domain,r.ticket}}; return ${p}OK;`);
	add("close",p+"status",binding+" *binding",
		`if(!binding) return ${p}INVALID; lb_cr_ref r=${br("*binding")}; void *app=NULL; int c=LB_CR(binding_get)(lb_component_key,r,&app);
    if(c) return lb_status(c); if(((lb_app *)app)->depth) return ${p}BUSY;
    lb_scope scope={.binding=r,.app=app}; uint64_t w[4]={0}; uint8_t tags[65]={0}; uint32_t fault=0;
    ${o.workerWire?"scope.app->closing=true;while(scope.app->jobs)lw_finish(scope.app->jobs);\n    ":closures?"scope.app->closing=true;\n    ":""}++scope.app->depth; ${closures?`int clean=${prefix}_call((uintptr_t)&scope,lb_dispatch,-3,NULL,0,w,tags,&fault);
    if(clean) { --scope.app->depth; scope.app->closing=false; return lb_native(clean); }
    `:""}int rc=${prefix}_call((uintptr_t)&scope,lb_dispatch,-1,NULL,0,w,tags,&fault); --scope.app->depth;
    if(rc) return lb_native(rc); c=LB_CR(binding_drop)(lb_component_key,&r); if(!c) *binding=(${binding}){0}; return lb_status(c);`);
	const ticketType=e=>p+cIdentifier(e.name)+"_closure";
	const ticketResult=e=>({
		type: ticketType(e)
		, empty: v=>"("+[0,1,2].map(k=>"!("+v+")._private["+k+"]").join(" && ")+")"
		, unpack: (v,w)=>v+"=("+ticketType(e)+"){{binding_ref.domain,binding_ref.ticket,"+w+"[0]}};"
	});
	for(const {e} of factories)
	{
		reserve(cIdentifier(e.name)+"_closure");
		defs.push("typedef struct { uint64_t _private[3]; } "+ticketType(e)+";");
	}
	const calls=entries.map((e,i)=>({e,i})).concat(factories.map(({e,i})=>({e,i: entries.length+i,apply: true})));
	for(const {i,e,apply} of calls)
	{
		const name=cIdentifier(e.name)+(apply?"_call":""),factory=!apply && e.result.kind==="io-closure";
		const a=apply?[byRef(e.result.argument,name+"_arg")]:e.parameters.map(t=>site(t.type,name+"_arg"));
		const r=factory?ticketResult(e):site(apply?e.result.reply:e.result,name+"_value"),err=e.effect==="EIO" && byRef(e.error,name+"_failure");
		if(e.result.kind==="apply") add(name+"_value_clear","void",r.type+" *v","if(v) { "+r.clear("*v")+" *v=("+r.type+"){0}; }");
		if(err && e.error.kind==="apply") add(name+"_failure_clear","void",err.type+" *v","if(v) { "+err.clear("*v")+" *v=("+err.type+"){0}; }");
		const inputs=help(e,apply);
		const params=names=>[apply?"const "+ticketType(e)+" *fn":binding+" binding",...a.map((v,j)=>v.arg+" "+(names?.[j]??"a"+j)),r.type+" *value",...err?[err.type+" *failure"]:[],p+"diagnostic *diag"];
		const bad=c=>"return lb_status("+c+");",retired=()=>"lean_bridge_native_runtime_retire(); status="+p+"UNAVAILABLE; goto exit;";
		let count=Number(!!apply);
		const pack=a.map((v,j)=>{
			const off=count; count+=v.count??1;
			return v.record?v.packAt("a"+j,off,bad):v.pack("a"+j,"w+"+3*off,bad);
		}).join("\n    ");
		add(name,p+"status",params().join(", "),`if(!value || !${r.empty("*value")} || ${o.workerWire?"!lw_empty(diag)":"!diag || diag->message.data || diag->message.len"}${err?" || !failure || !"+err.empty("*failure"):""}) return ${p}INVALID;
    ${apply?"if(!fn || !fn->_private[2]) return "+p+"STALE;\n    ":""}lb_cr_ref binding_ref=${br(apply?"*fn":"binding")}; void *app=NULL; int c=LB_CR(binding_get)(lb_component_key,binding_ref,&app); if(c) return lb_status(c);
    ${o.workerWire || closures?"if(((lb_app*)app)->closing) return "+p+"BUSY;\n    ":""}if(((lb_app*)app)->depth>=64) return ${p}LIMIT;
    size_t budget=0; uint64_t w[${Math.max(1,count*3)}]={${apply?"fn->_private[2]":"0"}},out[4]={0}; uint8_t tags[65]={0}; uint32_t fault=0;
    ${pack}
    ${r.record?"uint64_t exports[64]; ":""}lb_scope scope={.binding=binding_ref,.app=app${r.record?",.exports=exports":""}}; ++scope.app->depth;
    int rc=${prefix}_call((uintptr_t)&scope,lb_dispatch,${i},w,${count},out,tags,&fault);
    ${p}status status=lb_native(rc); (void)budget;
    if(!rc) { ${r.unpack("*value","out",retired)} ${r.record?"":"out[3]=0;"} }
    ${err?"else if(rc==3) { "+err.unpack("*failure","out",retired)+" out[3]=0; }":""}
    else if(rc==4) { diag->message=(${p}buffer){(uint8_t *)(uintptr_t)out[0],out[1]}; out[3]=0; }
    else if(rc==13) diag->host_code=fault;
    goto exit;
exit: ${prefix}_clear(out); ${r.record?"if(lb_record_exports_drop(&scope)){ (void)"+r.type+"_drop(value); lean_bridge_native_runtime_retire(); status="+p+"UNAVAILABLE; } ":""}lb_reset(&scope); --scope.app->depth; return status;`,params(inputs).join(", "));
	}
	for(const {e,i} of factories)
	{
		const type=ticketType(e);
		add(cIdentifier(e.name)+"_drop",p+"status",type+" *fn",`if(!fn) return ${p}INVALID;
    if(!fn->_private[0] && !fn->_private[1] && !fn->_private[2]) return ${p}OK;
    lb_cr_ref binding=${br("*fn")}; void *app=NULL; int c=LB_CR(binding_get)(lb_component_key,binding,&app); if(c) return lb_status(c);
    lb_scope scope={.binding=binding,.app=app}; if(scope.app->closing) return ${p}BUSY;
    uint64_t w[3]={fn->_private[2],0,0},out[4]={0}; uint8_t tags[65]={0}; uint32_t fault=0;
    ++scope.app->depth; int rc=${prefix}_call((uintptr_t)&scope,lb_dispatch,${2*entries.length+i},w,1,out,tags,&fault);
    lb_reset(&scope); --scope.app->depth; if(!rc) *fn=(${type}){0}; return lb_native(rc);`);
		if(o.wit)
		{
			// Only the private embedder sees these representations. The Wasm
			// application receives a canonical, instance-specific WIT resource.
			const n=cIdentifier(e.name),a=e.parameters.map(x=>site(x.type,n+"_arg")),arg=byRef(e.result.argument,n+"_input"),reply=byRef(e.result.reply,n+"_reply");
			const restored=`${type} fn={{binding._private[0],binding._private[1],key}};`;
			add("lb_wit_make_"+n,p+"status",[binding+" binding",...a.map((v,j)=>v.arg+" a"+j),"uint32_t *value",p+"diagnostic *diag"].join(", "),
				`if(!value || *value)return ${p}INVALID;
    ${type} fn={0};${p}status rc=${p}${n}(${["binding",...a.map((_,j)=>"a"+j),"&fn","diag"].join(",")});
    if(rc==${p}OK){if(!fn._private[2] || fn._private[2]>UINT32_MAX){(void)${p}${n}_drop(&fn);return ${p}INVALID;}*value=(uint32_t)fn._private[2];}return rc;`);
			add("lb_wit_invoke_"+n,p+"status",binding+" binding,uint32_t key,"+arg.arg+" arg,"+reply.type+" *value,"+p+"diagnostic *diag",
				restored+`return ${p}${n}_call(&fn,arg,value,diag);`);
			add("lb_wit_drop_"+n,p+"status",binding+" binding,uint32_t key,uint8_t *value,"+p+"diagnostic *diag",
				`if(!key || !value || *value || !diag)return ${p}INVALID;${restored}${p}status rc=${p}${n}_drop(&fn);
    return rc==${p}STALE?${p}OK:rc;`);
		}
	}
	const worker=o.workerWire?cHostWorkers(o,{p,byRef,add,reserve,defs,help}):"";
	const header="#ifndef "+guard+"\n#define "+guard+"\n#include <stdbool.h>\n#include <stddef.h>\n#include <stdint.h>\n#ifdef __cplusplus\nextern \"C\" {\n#endif\n"+defs.join("\n")+"\n#ifdef __cplusplus\n}\n#endif\n#endif\n";
	const source=`#include "public.h"
#include "host-registry.h"
static const char lb_component_key[]="${identity}";
static const char *const lb_keys[]={${model.kinds.map(k=>JSON.stringify(k.key)).join(",")}};
typedef struct { ${p}hosts methods; void *context; unsigned depth; ${o.workerWire?"struct lw_job *jobs; bool closing;":closures?"bool closing;":""}} lb_app;
typedef struct { lb_cr_ref binding,temp; lb_app *app; const char *key; void *buffer;${records.size?" uint64_t *exports; size_t nexports;":""} } lb_scope;
static void lb_reset(lb_scope *s) { free(s->buffer); s->buffer=NULL; if(s->temp.ticket) LB_CR(drop)(s->key,&s->temp); }
${records.size?`/* A native record can fail after exporting an earlier object. Hold each
   temporary export ticket until the public row has cloned its own fields. */
static int lb_record_exports_drop(lb_scope *s) {
    int failed=0;
    while(s->nexports){ uint64_t a[2]={s->exports[--s->nexports],0},out[3]={0};
        if(LB_CR(refop)(s->binding.ticket,lb_keys,${model.kinds.length},-8,a,2,out)) failed=1; }
    return failed;
}
`:""}static void lb_dispose(lb_cr_fn fn,void *ptr) { ((void (*)(void *))fn)(ptr); }
static ${p}status lb_status(int c) { switch(c) {case CR_OK:return ${p}OK;case CR_STALE:return ${p}STALE;case CR_LIMIT:return ${p}LIMIT;case CR_INVALID:return ${p}INVALID;default:return ${p}UNAVAILABLE;} }
static ${p}status lb_native(int c) { switch(c) {case 0:return ${p}OK;case 3:return ${p}DECLARED_ERROR;case 4:return ${p}IO_ERROR;case 5:return ${p}INVALID;case 11:case 12:return ${p}LIMIT;case 13:return ${p}HOST_ERROR;case 14:return ${p}BUSY;${closures?"case 16:return "+p+"STALE;":""}default:return ${p}UNAVAILABLE;} }
#include "host-copied.h"
static int lb_dispatch(uint64_t id,int32_t op,const uint64_t *w,size_t n,uint64_t *out,uint32_t *fault) {
    lb_scope *scope=(lb_scope *)(uintptr_t)id; lb_app *s=scope->app;
    ${records.size?`if(op==-9 && scope->exports) {
        if(scope->nexports>=64) return 2;
        int rc=LB_CR(refop)(scope->binding.ticket,lb_keys,${model.kinds.length},op,w,n,out);
        if(!rc) scope->exports[scope->nexports++]=out[0];
        return rc;
    }
    `:""}if(op<0) return LB_CR(refop)(scope->binding.ticket,lb_keys,${model.kinds.length},op,w,n,out);
    lb_reset(scope);
    switch(op) { ${cases.join("\n")} default: return 2; }
}
${worker?worker+"\n":""}${code.join("\n")}
`;
	return {header,source,symbols,prefix: p};
};
