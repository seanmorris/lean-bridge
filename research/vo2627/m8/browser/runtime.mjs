/** One private Wasm instance and one owner table per open(). */
import loadModule from "./internal/module.mjs";
import * as validate from "./internal/validators.mjs";
import { createCopies } from "./internal/copies.mjs";
import { connect } from "./internal/views.mjs";
import { metadata, table, id, wasmHash } from "./internal/model.mjs";

const cap = 16 * 1024 * 1024;
const decoder = new TextDecoder("utf-8",{fatal:true,ignoreBOM:true});
const encoder = new TextEncoder();
const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2,"0")).join("");
const join = list => {
    const size = list.reduce((n,b) => n+b.length,0);
    if (size > cap + 76) throw new RangeError("Frame limit");
    const out = new Uint8Array(size);
    let i = 0;
    for (const part of list) { out.set(part,i); i+=part.length; }
    return out;
};
const word = n => {
    if (!Number.isInteger(n) || n<0 || n>0xffffffff) throw new RangeError("Expected uint32");
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0,n,true);
    return bytes;
};
const key = s => {
    if (typeof s!=="string" || !s.isWellFormed() || s.length>cap) throw new TypeError("Invalid string");
    const data = encoder.encode(s);
    if (data.length>cap) throw new TypeError("String limit");
    return data;
};
const uint = (data,at=0) => new DataView(data.buffer,data.byteOffset,data.byteLength).getUint32(at,true);
const requireValue = ok => { if (!ok) throw new TypeError("Invalid graph frame"); };

function pack(indices,values) {
    let left=262144, room=cap;
    const chunks=[];
    const push = bytes => {
        room -= bytes.length;
        requireValue(room>=0);
        chunks.push(bytes);
    };
    function write(i,v,depth) {
        requireValue(depth<=128 && --left>=0);
        const t=table.types[i];
        const child=(index,value) => write(index,value,depth+1);
        const fields=rows => rows.forEach(([k,j])=>child(j,v[k]));
        switch(t.kind) {
        case "nat": {
            requireValue(typeof v==="bigint" && v>=0n);
            const text=v.toString(16);
            const limbs=v===0n ? 0 : Math.ceil(text.length/8);
            push(word(limbs));
            requireValue(limbs*4<=room);
            const result=new Uint8Array(limbs*4);
            for (let k=text.length;k>0 && limbs;k-=2)
                result[(text.length-k)/2]=parseInt(text.slice(Math.max(0,k-2),k),16);
            push(result);
            break;
        }
        case "string": {
            const text=key(v);
            push(word(text.length)); push(text);
            break;
        }
        case "array":
            push(word(v.length));
            for (const item of v) child(t.element,item);
            break;
        case "tuple": t.fields.forEach(([,idx],k)=>child(idx,v[k])); break;
        case "option": push(word(Number(v.tag==="some"))); if (v.tag==="some") fields(t.fields); break;
        case "record": fields(t.fields); break;
        case "variant": {
            const k=t.cases.findIndex(([name])=>name===v.kind);
            push(word(k)); fields(t.cases[k][1]);
            break;
        }
        default: throw new TypeError("Unsupported graph");
        }
    }
    indices.forEach((i,k)=>write(i,values[k],0));
    return join(chunks);
}

function unpack(index,bytes) {
    let left=262144, offset=0;
    const take=n=>{
        requireValue(offset+n<=bytes.length);
        offset+=n;
        return bytes.subarray(offset-n,offset);
    };
    const next=()=>uint(take(4));
    function read(i,depth) {
        requireValue(depth<=128 && --left>=0);
        const t=table.types[i], child=j=>read(j,depth+1);
        const fields=rows=>Object.fromEntries(rows.map(([name,j])=>[name,child(j)]));
        switch(t.kind) {
        case "nat": { const n=next(); return n ? BigInt("0x"+hex(take(n*4).reverse())) : 0n; }
        case "string": return decoder.decode(take(next()));
        case "tuple": return t.fields.map(([,j])=>child(j));
        case "record": return fields(t.fields);
        case "array": { const n=next(); requireValue(n<=left); return Array.from({length:n},()=>child(t.element)); }
        case "option": { const n=next(); requireValue(n<=1); return n ? {tag:"some",...fields(t.fields)} : {tag:"none"}; }
        case "variant": {
            const [kind,rows]=t.cases[next()];
            return {kind,...fields(rows)};
        }
        default: throw new TypeError("Unsupported graph");
        }
    }
    const result=read(index,0);
    requireValue(offset===bytes.length);
    return result;
}

function transport(module) {
    const invoke=(request,copy=false)=>{
        if (!module) throw new Error("View session retired");
        const m=module;
        try {
            const pointer=m._malloc(request.length);
            if (!pointer) throw new Error("No frame storage");
            m.HEAPU8.set(request,pointer);
            const status=m._run_frame(pointer,request.length,Number(copy));
            m._free(pointer);
            const begin=m._answer(), size=m._length();
            requireValue(status>=0 && status<=7 && size<=cap && (!status || !size) && begin+size<=m.HEAPU8.length);
            return {status,data:m.HEAPU8.slice(begin,begin+size)};
        } catch (e) {
            module=null;
            throw e;
        }
    };
    return {
        send: async body=>{ await Promise.resolve(); return invoke(body); },
        retire: ()=>{ module=null; },
        done: Promise.resolve(),
        call(name,args) {
            requireValue(Object.hasOwn(table.roots,name));
            const root=table.roots[name];
            const request=join([word(root.op),pack(root.parameters,args)]);
            const {status,data}=invoke(request,true);
            if (status) throw new TypeError("Lean rejected "+name+" ("+status+")");
            return unpack(root.result,data);
        }
    };
}

export async function open() {
    const response=await fetch(new URL("./internal/module.wasm",import.meta.url));
    if (!response.ok) throw new Error("Missing Wasm");
    const wasmBinary=new Uint8Array(await response.arrayBuffer());
    if (hex(new Uint8Array(await crypto.subtle.digest("SHA-256",wasmBinary)))!==wasmHash)
        throw new Error("Wasm digest mismatch");
    const io=transport(await loadModule({wasmBinary}));
    const {copies,validateData}=createCopies(io);
    const names={checked:"CheckedNat",tree:"Tree",entries:"TreeEntries",nested:"NestedTree"};
    const check=(method,value)=>validate["assert"+names[method.shape]](value,method.name);
    const encode=(method,value)=>{
        validateData(value);
        check(method,value);
        return pack([method.type],[value]);
    };
    const decode=(method,data)=>{
        const value=unpack(method.type,data);
        check(method,value);
        return value;
    };
    const views=await connect({io,id,methods:metadata.methods,encode,decode,join,word,key,uint});
    return Object.freeze({copies,views,route:metadata.route});
}
