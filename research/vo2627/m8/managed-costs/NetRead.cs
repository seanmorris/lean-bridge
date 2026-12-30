using System.Diagnostics;
using System.Numerics;
using VoGraph;
using Record = System.Collections.Generic.Dictionary<string,object?>;

static void Check(bool valid) {
    if (!valid) throw new InvalidOperationException("discard observation");
}
static void Memory(string name) {
    long used=GC.GetTotalMemory(true);
    Console.WriteLine($"{name} {Environment.WorkingSet} {used}");
}
static long Now()=>Stopwatch.GetTimestamp();
static long Ns(long t)=>(long)Stopwatch.GetElapsedTime(t).TotalNanoseconds;
static void Elapsed(string name,long t)=>Console.WriteLine($"{name} {Ns(t)}");
static Record Leaf(int n)=>new(){["kind"]="leaf",["n"]=(BigInteger)n};
static long Value(object? t)=>(long)(BigInteger)((Record)t!)["n"]!;
static object?[] Children(object? t)=>(object?[])((Record)t!)["xs"]!;
static long Last(object? t)=>Value(Children(t)[127]);
static long Sum(object? t)=>Children(t).Sum(Value);
static void Series(string name,long expected,int count,params Func<long>[] ops) {
    foreach(var op in ops) for(int i=0;i<8;i++) Check(op()==expected);
    for(int batch=0;batch<6;batch++) {
        long[] times=new long[ops.Length];
        for(int j=0;j<ops.Length;j++) {
            int k=(j+batch)%ops.Length;
            long begin=Now();
            for(int n=0;n<count;n++) Check(ops[k]()==expected);
            times[k]=Ns(begin);
        }
        Console.WriteLine(name+" "+string.Join(" ",times));
    }
}
var input=new Record{["kind"]="children",["xs"]=Enumerable.Range(0,128).Select(Leaf).ToArray()};
Memory("before");
long t=Now();
var package=new Package(args[0],args[1]);
var copies=new Copies(package);
Check(Sum(copies.Call("tree",input))==8128);
Elapsed("first",t);
t=Now();
var s=new Views(package);
Elapsed("open",t);
t=Now();
var root=s.Root(Views.Tree,input);
Elapsed("root",t);
Memory("held");
long Read(int i){
    using var c=s.Child(root,i);
    return Value(s.Snapshot(c,"tree"));
}
Series("one",127,8,()=>Last(copies.Call("tree",input)),()=>Last(s.Snapshot(root,"tree")),()=>Read(127));
Series("all",8128,2,()=>Sum(copies.Call("tree",input)),()=>Sum(s.Snapshot(root,"tree")),()=>{
    long total=0;
    for(int i=0;i<128;i++)total+=Read(i);
    return total;
});
using(var next=s.Root(Views.Tree,Leaf(256))){
    Series("effects",1,8,()=>{s.Pass(Views.Tree,root).Dispose();return 1;},
        ()=>{s.ReplaceElement(root,0,next).Dispose();return 1;},()=>{
            try{s.Child(root,128);return 0;}
            catch(RefusedException e){return e.Status==6?1:0;}
        });
    using var edited=s.ReplaceElement(root,0,next);
    Check(Sum(s.Snapshot(edited,"tree"))==8384 && Sum(s.Snapshot(root,"tree"))==8128);
}
s.FailAfter(0);
try{s.Snapshot(root,"tree");Check(false);}
catch(RefusedException e){Check(e.Status==3);}
finally{s.FailAfter(null);}
Check(Sum(s.Snapshot(root,"tree"))==8128);
Memory("loaded");
t=Now();
root.Dispose();
Elapsed("release",t);
var counts=s.Counts();
Check(counts.Owners==0 && counts.Live==0 && counts.Passes==56 && copies.Live==0);
Console.WriteLine($"final {counts.Owners} {counts.Live} {counts.Passes} {copies.Live}");
Memory("empty");
t=Now();
s.Dispose();
Elapsed("close",t);
Memory("after");
