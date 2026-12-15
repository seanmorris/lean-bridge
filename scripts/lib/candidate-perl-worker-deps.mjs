/** @file Stage only authentic, architecture-independent CPAN libraries for the four isolated worker interpreters. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
export const perlWorkerDists={
	"Future-0.54": "9af138ff632292bfc45c11906e3c39739fae07be729ff2f89f44d092319c5967"
	, "IO-Async-0.805": "77f997b74953dbdf63a750fcff4338d1bfacd89100e1fb27c3473f0a222a9a0c"
	, "Struct-Dumb-0.14": "13c148536b10e28c6e0b4e132f29e4ca6e69b5749059c44157a27e84a5459436"
};
/**
 * Stage the worker's downstream Perl dependencies.
 *
 * @param root - Root directory for this isolated replay.
 */
export async function stagePerlWorkerDeps(root)
{
	await mkdir(root);const dirs=[],pins={};
	for(const [name,pin] of Object.entries(perlWorkerDists))
	{
		const raw=execFileSync("curl",["--fail","--silent","--show-error","--location","--retry","2","--max-time","45","https://cpan.metacpan.org/authors/id/P/PE/PEVANS/"+name+".tar.gz"],{maxBuffer: 2<<20});
		assert.equal(sha256(raw),pin,name);const tar=(...args)=>execFileSync("tar",args,{input: raw,maxBuffer: 4<<20});
		const names=tar("-tzf","-").toString().trimEnd().split("\n").filter(p=>p.startsWith(name+"/lib/")&&p.endsWith(".pm"));
		assert.ok(names.length>0);assert.equal(new Set(names).size,names.length);
		const dir=resolve(root,name,"lib");dirs.push(dir);const files={};
		for(const entry of names)
		{
			const rel=entry.slice(name.length+5);assert.match(rel,/^(?:[A-Za-z0-9_]+\/)*[A-Za-z0-9_]+\.pm$/u);
			const bytes=tar("-xzOf","-",entry);assert.ok(bytes.length>0);const p=join(dir,rel);await mkdir(dirname(p),{recursive: true});
			await writeFile(p,bytes,{flag: "wx"});files[rel]=sha256(bytes);
		}
		pins[name]={sha256: pin,files};
	}
	return {library: dirs.join(":"),pins};
}
/**
 * Verify the dependency installation and library location.
 *
 * @param command - Command used to run the installed client.
 * @param library - Library directory for the client dependencies.
 */
export async function checkPerlWorkerDeps(command,library)
{
	const code='use Future 0.54;use IO::Async::Loop 0.805;use IO::Async::Loop::Poll;use Struct::Dumb 0.14;use JSON::PP;my $loop=IO::Async::Loop::Poll->new;my $f=$loop->new_future; $f->done(19);die unless $f->get==19; print JSON::PP->new->canonical->encode({map {$_=>$INC{$_}} qw(Future.pm IO/Async/Loop.pm IO/Async/Loop/Poll.pm Struct/Dumb.pm)});';
	const files=JSON.parse(execFileSync(command,["-e",code],{env: {PATH: "/unavailable",PERL5LIB: library},timeout: 15000}));
	const [future,io,struct]=library.split(":");assert.deepEqual(files,{"Future.pm": join(future,"Future.pm"),"IO/Async/Loop.pm": join(io,"IO/Async/Loop.pm"),"IO/Async/Loop/Poll.pm": join(io,"IO/Async/Loop/Poll.pm"),"Struct/Dumb.pm": join(struct,"Struct/Dumb.pm")});
	const result={};for(const [id,file] of Object.entries(files))result[id]=sha256(await readFile(file));return result;
}
