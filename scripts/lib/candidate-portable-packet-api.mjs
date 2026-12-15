/** @file Check published public declarations as well as the richer Lean field identities in the component IR. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

/**
 * Check the generated Packet member names and signatures for the selected language.
 *
 * @param suite - Selected application or signature suite.
 * @param host - Downstream language or runtime profile.
 * @param text - Public interface text from the installed package.
 */
export function packetApi(suite,host,text)
{
	assert.ok(["aliases","variants","recursive"].includes(suite)&&["python","ruby","rust"].includes(host));
	const alias=suite==="aliases",method=alias?"change_packet":"echo_nested",record=alias?"PacketView":"Nested";
	const unique=(re,s=text)=>{const matches=[...s.matchAll(re)];assert.equal(matches.length,1,host+" missing or ambiguous "+re);return matches[0];};
	if(suite==="recursive")
	{
		if(host==="python")
		{
			const block=unique(/^class Envelope:\n((?: {4}[^\n]+\n)+)/gm)[1];
			unique(/^ {4}tree: TreeAlias$/gm,block);unique(/^TreeAlias: _TypeAlias = Tree$/gm);
			unique(/^def envelope\(\w+: Envelope\) -> Envelope:$/gm);
		}else if(host==="ruby")
		{
			const block=unique(/^ {4}class Envelope\n([\s\S]+?)^ {4}end$/gm)[1];
			unique(/^ {6}# tree: TreeAlias$/gm,block);unique(/^ {6}attr_reader :tree, :alternatives, :fallback, :outcome, :marker$/gm,block);
			unique(/^ {6}def initialize\(tree:, alternatives:, fallback:, outcome:, marker:\)$/gm,block);
			unique(/^ {4}def envelope\(arg0\)$/gm);
		}else
		{
			const block=unique(/^pub struct Envelope \{\n([^}]+)\}/gm)[1];
			unique(/^ {4}pub tree: Tree,$/gm,block);unique(/^pub type TreeAlias = Tree;$/gm);
			unique(/^pub fn envelope\(arg0: &Envelope\) -> Result<Envelope, Error> \{$/gm);
		}
		return sha256(canonicalJson({suite,host,record: "Envelope",method: "envelope",fields: ["tree:Tree"]}));
	}
	let fields;
	if(host==="python")
	{
		const packet=unique(/^class Packet:\n((?: {4}[^\n]+\n)+)/gm)[1];
		if(alias)
		{
			unique(/^ {4}count: Count$/gm,packet);unique(/^Count: _TypeAlias = int$/gm);unique(/^PacketView: _TypeAlias = Packet$/gm);fields=["count:Count"];
		}else
		{
			unique(/^ {4}current: Signal$/gm,packet);
			const seq=unique(/^ {4}events: (_Array[0-9]+)$/gm,packet)[1];
			unique(new RegExp("^"+seq+" = tuple\\[Signal, \\.\\.\\.\\] \\| list\\[Signal\\]$","gm"));fields=["current:Signal","events:sequence(Signal)"];
		}
		unique(new RegExp("^def "+method+"\\([a-zA-Z_][a-zA-Z_0-9]*: "+record+"\\) -> "+record+":$","gm"));
	}else if(host==="rust")
	{
		const packet=unique(/^pub struct Packet \{\n([^}]+)\}/gm)[1];
		if(alias)
		{
			unique(/^ {4}pub count: Count,$/gm,packet);unique(/^pub type Count = AU32;$/gm);unique(/^pub type AU32 = u32;$/gm);unique(/^pub type PacketView = Packet;$/gm);fields=["count:Count"];
		}else
		{
			unique(/^ {4}pub current: Signal,$/gm,packet);unique(/^ {4}pub events: Vec<Signal>,$/gm,packet);fields=["current:Signal","events:Vec<Signal>"];
		}
		unique(new RegExp("^pub fn "+method+"\\([a-zA-Z_][a-zA-Z_0-9]*: &"+record+"\\) -> Result<"+record+", Error> \\{$","gm"));
	}else
	{
		const names=alias?["count","text","rows","maybe","outcome"]:["current","events","fallback","modes"];
		const block=unique(/^ {4}class Packet\n([\s\S]+?)^ {4}end$/gm)[1];
		unique(new RegExp("^      attr_reader "+names.map(n=>":"+n).join(", ")+"$","gm"),block);
		unique(new RegExp("^      def initialize\\("+names.map(n=>n+":").join(", ")+"\\)$","gm"),block);
		unique(new RegExp("^    def "+method+"\\(arg0\\)$","gm"));fields=alias?["count:reader"]:["current:reader","events:reader"];
	}
	return sha256(canonicalJson({suite,host,record,method,fields}));
}
