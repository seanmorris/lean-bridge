/** @file Check published public declarations as well as the richer Lean field identities in the component IR. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

export function packetApi(suite,host,text){
	assert.ok(["aliases","variants"].includes(suite)&&["python","ruby","rust"].includes(host));
	const alias=suite==="aliases",method=alias?"change_packet":"echo_nested",record=alias?"PacketView":"Nested";
	const unique=(re,s=text)=>{const matches=[...s.matchAll(re)];assert.equal(matches.length,1,host+" missing or ambiguous "+re);return matches[0];};
	let fields;
	if(host==="python"){
		const packet=unique(/^class Packet:\n((?:    [^\n]+\n)+)/gm)[1];
		if(alias){
			unique(/^    count: Count$/gm,packet);unique(/^Count: _TypeAlias = int$/gm);unique(/^PacketView: _TypeAlias = Packet$/gm);fields=["count:Count"];
		}else{
			unique(/^    current: Signal$/gm,packet);
			const seq=unique(/^    events: (_Array[0-9]+)$/gm,packet)[1];
			unique(new RegExp("^"+seq+" = tuple\\[Signal, \\.\\.\\.\\] \\| list\\[Signal\\]$","gm"));fields=["current:Signal","events:sequence(Signal)"];
		}
		unique(new RegExp("^def "+method+"\\([a-zA-Z_][a-zA-Z_0-9]*: "+record+"\\) -> "+record+":$","gm"));
	}else if(host==="rust"){
		const packet=unique(/^pub struct Packet \{\n([^}]+)\}/gm)[1];
		if(alias){
			unique(/^    pub count: Count,$/gm,packet);unique(/^pub type Count = AU32;$/gm);unique(/^pub type AU32 = u32;$/gm);unique(/^pub type PacketView = Packet;$/gm);fields=["count:Count"];
		}else{
			unique(/^    pub current: Signal,$/gm,packet);unique(/^    pub events: Vec<Signal>,$/gm,packet);fields=["current:Signal","events:Vec<Signal>"];
		}
		unique(new RegExp("^pub fn "+method+"\\([a-zA-Z_][a-zA-Z_0-9]*: &"+record+"\\) -> Result<"+record+", Error> \\{$","gm"));
	}else{
		const names=alias?["count","text","rows","maybe","outcome"]:["current","events","fallback","modes"];
		const block=unique(/^    class Packet\n([\s\S]+?)^    end$/gm)[1];
		unique(new RegExp("^      attr_reader "+names.map(n=>":"+n).join(", ")+"$","gm"),block);
		unique(new RegExp("^      def initialize\\("+names.map(n=>n+":").join(", ")+"\\)$","gm"),block);
		unique(new RegExp("^    def "+method+"\\(arg0\\)$","gm"));fields=alias?["count:reader"]:["current:reader","events:reader"];
	}
	return sha256(canonicalJson({suite,host,record,method,fields}));
}
