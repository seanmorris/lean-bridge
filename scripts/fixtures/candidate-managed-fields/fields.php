<?php
declare(strict_types=1);
require __DIR__ . '/vendor/autoload.php';
use LeanTariffQuotes\{LeanBridgeError, TariffInput};
use function LeanTariffQuotes\{apply_tariff_with_host_fields, echo_tariff_with_host_fields, make_tariff, visit_application_quote, staged_quote, with_recovery};
function check(bool $ok): void { if (!$ok) throw new LogicException('wrong installed result'); }
function stale(int $status, callable $use): void {
    try { $use(); } catch (LeanBridgeError $e) { check($e->getCode() === $status); return; }
    throw new LogicException('expired callable accepted');
}
foreach ([0,40,4294967294] as $base) {
    $hits=0;
    $row=new TariffInput(function(int $n) use (&$hits): int { return 40+$n+(++$hits); });
    $a=apply_tariff_with_host_fields($row,2); $b=apply_tariff_with_host_fields($row,2);
    $dead=echo_tariff_with_host_fields($row)->quote;
    try { stale(10,fn()=>$dead(2)); } finally { $dead->close(); }
    check($a===43 && $b===44 && $hits===2);
    $source=make_tariff($base)->quote; $view=$kept=null; $marker=new RuntimeException('reject');
    try {
        try { visit_application_quote($source,fn($q,$n)=>throw $marker,1); throw new LogicException('lost exception'); }
        catch (RuntimeException $e) { check($e===$marker); }
        $incoming=visit_application_quote($source,function($q,$n) use (&$view,&$kept) { $view=$q; $kept=$q->retain(); return $q($n); },2);
    } finally { $source->close(); }
    stale(4,fn()=>$view(1));
    $fallback=make_tariff(800)->quote;
    try {
        $retained=$kept(3);
        $choose=function($n) use ($kept) { check($n===9); return $kept; };
        $staged=staged_quote(with_recovery($choose,$fallback),9,4);
        check($incoming===(($base+2)&0xffffffff) && $retained===(($base+3)&0xffffffff) && $staged===(($base+4)&0xffffffff));
        echo implode(',',[$base,$a,$b,$hits,$incoming,$retained,$staged]),"\n";
    } finally { $kept->close(); $fallback->close(); }
}
