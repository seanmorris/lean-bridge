<?php
/** Linux x86-64. Keep measurements in the parent. Never return an inherited View to PHP. */
declare(strict_types=1);
require __DIR__ . '/../php/ffi/Vo.php';
use Vo\{Package,Views,Refused,Copies};

function check(bool $ok): void {
    if (!$ok) throw new RuntimeException('unexpected PHP lifecycle result');
}
function stale(Closure $op): void {
    try {
        $op();
    } catch (Refused $e) {
        check($e->status === Views::STALE);
        return;
    }
    throw new RuntimeException('inherited operation succeeded');
}
function sample(FFI $lib): array {
    gc_collect_cycles();
    $heap = memory_get_usage();
    $info = $lib->mallinfo2();
    $maps = file_get_contents('/proc/self/smaps_rollup');
    $row = ['heap'=>$heap, 'arenaUsed'=>$info->uordblks, 'mapped'=>$info->hblkhd];
    foreach (['Rss','Anonymous'] as $key) {
        check(preg_match('/^'.$key.':\s+(\d+) kB$/m', $maps, $match)===1);
        $row[$key] = (int)$match[1]*1024;
    }
    return $row;
}
function exercise(Package $p, array $tree, bool $fork): void {
    $session = new Views($p);
    $root = $session->root(Views::TREE,$tree);
    $child = $session->child($root,127);
    check($session->snapshot($child,'tree')['n']===127);
    if ($fork) {
        $pid = pcntl_fork();
        check($pid>=0);
        if ($pid===0) {
            stale(fn()=>$session->snapshot($child,'tree'));
            stale(fn()=>$session->pass(Views::TREE,$root));
            stale(fn()=>new Views($p));
            check($session->destroy()===Views::STALE);
            exit(0);
        }
        check(pcntl_waitpid($pid,$status)===$pid && pcntl_wifexited($status) && pcntl_wexitstatus($status)===0);
    }
    check($session->snapshot($child,'tree')['n']===127);
    check($session->snapshot($root,'tree')===$tree);
    $child->close();
    $root->close();
    $counts=$session->counts();
    check($counts['owners']===0 && $counts['live']===0 && $session->destroy()===Views::OK);
}
check(PHP_INT_SIZE===8 && in_array($argv[2],['copies,views','views,copies'],true));
$lib=FFI::cdef('struct mallinfo2 { size_t arena,ordblks,smblks,hblks,hblkhd,usmblks,fsmblks,uordblks,fordblks,keepcost; };
    struct mallinfo2 mallinfo2(void);','libc.so.6');
$tree=['kind'=>'children','xs'=>array_map(static fn($n)=>['kind'=>'leaf','n'=>$n],range(0,127))];
$p=new Package($argv[1],$argv[2]==='views,copies');
$copies=new Copies($p);
$fork=function_exists('pcntl_fork');
exercise($p,$tree,$fork);
check($copies->call('tree',$tree)===$tree && $copies->live()===0);
$rows=[];
foreach ([0,32,128,256,512] as $stop) {
    for ($i=$last??0;$i<$stop;++$i) if (!isset($argv[3])) exercise($p,$tree,false);
    $last=$stop;
    check($copies->live()===0);
    $rows[]=['sessions'=>$stop]+sample($lib);
}
echo json_encode(['version'=>PHP_VERSION,'order'=>$argv[2],'fork'=>$fork,'parents'=>isset($argv[3]) ? 1 : 513,
    'owners'=>0,'live'=>0,'samples'=>$rows],JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT),"\n";
