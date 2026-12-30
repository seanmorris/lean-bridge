<?php
/** Compare PHP-managed allocation deltas with and without a Lean call. */
declare(strict_types=1);
require __DIR__ . '/../php/ffi/Vo.php';
use Vo\{Package,Views};
function run(string $name, Closure $operation): array {
    for ($i=0;$i<32;++$i) $operation();
    gc_collect_cycles();
    $before = memory_get_usage();
    for ($i=0;$i<1024;++$i) $operation();
    gc_collect_cycles();
    $delta = memory_get_usage()-$before;
    return [$name,$delta];
}
$p = new Package($argv[1],$argv[2]==='views,copies');
$ffi=$p->ffi;
$type=$ffi->type('vo_runtime *');
$array=FFI::arrayType($ffi->type('uint32_t'),[128]);
$rows = [];
$rows[]=run('no-op',static fn()=>true);
$rows[]=run('named value',static fn()=>$ffi->new('vo_view'));
$rows[]=run('pointer by string',static fn()=>$ffi->new('vo_runtime *'));
$rows[]=run('pointer by type',static fn()=>$ffi->new($type));
$rows[]=run('array by string',static fn()=>$ffi->new('uint32_t[128]'));
$rows[]=run('array by type',static fn()=>$ffi->new($array));
$rows[]=run('array by fresh type',static fn()=>$ffi->new(FFI::arrayType($ffi->type('uint32_t'),[128])));
$rows[]=run('empty session',static function() use($p){
    if ((new Views($p))->destroy()!==Views::OK) throw new RuntimeException('destroy');
});
$element=$ffi->type("probe_tree_t");
$fixed=FFI::arrayType($element,[1]);
$rows[]=run('struct type',static fn()=>FFI::arrayType($element,[1]));
$rows[]=run('allocate struct',static fn()=>$ffi->new(FFI::arrayType($element,[1])));
$rows[]=run('read struct',static fn()=>$ffi->new(FFI::arrayType($element,[1]))[0]);
$rows[]=run('address of struct',static fn()=>FFI::addr($ffi->new(FFI::arrayType($element,[1]))[0]));
$rows[]=run('fixed array',static fn()=>FFI::addr($ffi->new($fixed)[0]));
$seq=$ffi->type("probe_graph_1bcf750c0d463f1244c3_t");
$inner=$seq->getStructFieldType("data")->getPointerType();
$fixedInner=FFI::arrayType($inner,[1]);
$rows[]=run('pointer element',static fn()=>FFI::arrayType($inner,[1]));
$rows[]=run('assign address',static function() use($ffi,$seq,$inner){
    $items=$ffi->new(FFI::arrayType($inner,[1]));
    $target=$ffi->new($seq);
    $target->data=FFI::addr($items[0]);
});
$rows[]=run('assign cached array',static function() use($ffi,$seq,$fixedInner){
    $items=$ffi->new($fixedInner);
    $target=$ffi->new($seq);
    $target->data=FFI::addr($items[0]);
});
$rows[]=run('write leaf',static function() use($p){
    $p->write($p->make("probe_tree_t"),['kind'=>'leaf','n'=>127]);
    $p->release();
});
$rows[]=run('write through index',static function() use($p,$inner){
    $items=$p->make(FFI::arrayType($inner,[1]));
    $p->write($items[0],['kind'=>'leaf','n'=>127]);
    $p->release();
});
$rows[]=run('fixed index',static function() use($p,$fixedInner){
    $items=$p->make($fixedInner);
    $p->write($items[0],['kind'=>'leaf','n'=>127]);
    $p->release();
});
$rows[]=run('write sequence',static function() use($p,$seq){
    $p->write($p->make($seq),[['kind'=>'leaf','n'=>127]]);
    $p->release();
});
$rows[]=run('named index',static function() use($p){
    $items=$p->make("probe_tree_t[1]");
    $p->write($items[0],['kind'=>'leaf','n'=>127]);
    $p->release();
});
$rows[]=run('array element metadata',static function() use($p,$inner){
    $items=$p->make(FFI::arrayType($inner,[1]));
    FFI::typeof($items[0])->getStructFieldNames();
    $p->release();
});
$v=new Views($p);
$tree=['kind'=>'children','xs'=>array_fill(0,128,['kind'=>'leaf','n'=>127])];
foreach ([0,1,16,128] as $size) {
    $input=['kind'=>'children','xs'=>array_slice($tree['xs'],0,$size)];
    $rows[]=run("encode $size",static function() use($p,$input){
        $p->write($p->make('probe_tree_t'),$input);
        $p->release();
    });
}
$rows[]=run('shared session' ,static function() use($v,$tree){
    $r=$v->root(Views::TREE,$tree);
    $r->close();
});
if ($v->destroy()!==Views::OK) throw new RuntimeException('final destroy');
echo json_encode($rows,JSON_THROW_ON_ERROR),"\n";
