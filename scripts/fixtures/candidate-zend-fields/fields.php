<?php
declare(strict_types=1);
use Brick\Math\BigInteger as U;
use LeanTariffQuotes\{LeanBridgeError, TariffInput};
use function LeanTariffQuotes\{apply_tariff_with_host_fields, echo_tariff_with_host_fields, make_tariff, visit_application_quote, staged_quote, with_recovery};

function check(bool $ok): void { if (!$ok) throw new LogicException('unexpected callable result'); }
function stale(int $status, Closure $use): void {
    try { $use(); } catch (LeanBridgeError $e) { check($e->getCode() === $status); return; }
    throw new LogicException('expired callable accepted');
}
function live(): int {
    if (!function_exists('owned_installed_snapshot')) dl('observer.so');
    gc_collect_cycles();
    return owned_installed_snapshot()['liveIdentities'];
}
function prices(string $base): array {
    $hits=0; $two=U::of(2);
    $row=new TariffInput(static function(U $n) use (&$hits): U { return $n->plus(40 + ++$hits); });
    $a=apply_tariff_with_host_fields($row,$two); $b=apply_tariff_with_host_fields($row,$two);
    $dead=echo_tariff_with_host_fields($row)->quote;
    try { stale(10,fn()=>$dead($two)); } finally { $dead->close(); }
    check((string)$a==='43' && (string)$b==='44' && $hits===2);
    $source=make_tariff(U::of($base))->quote; $view=$kept=null; $marker=new RuntimeException('reject');
    try {
        try { visit_application_quote($source,fn($q,$n)=>throw $marker,U::of(1)); throw new LogicException('lost exception'); }
        catch (RuntimeException $e) { check($e===$marker); }
        $incoming=visit_application_quote($source,function($q,U $n) use (&$view,&$kept): U { $view=$q; $kept=$q->retain(); return $q($n); },$two);
    } finally { $source->close(); }
    stale(4,fn()=>$view(U::of(1)));
    $fallback=make_tariff(U::of(800))->quote;
    try {
        $retained=$kept(U::of(3)); $choose=function(U $n) use ($kept) { check((string)$n==='9'); return $kept; };
        $staged=staged_quote(with_recovery($choose,$fallback),U::of(9),U::of(4));
        return [$base,(string)$a,(string)$b,(string)$hits,(string)$incoming,(string)$retained,(string)$staged];
    } finally { $kept->close(); $fallback->close(); }
}
check(PHP_INT_SIZE===4 && PHP_MAJOR_VERSION===8 && PHP_MINOR_VERSION===4);
$direct=['baseline'=>live()]; $rows=[];
foreach (['0','40','4294967294'] as $base) { $rows[]=prices($base); check(live()===$direct['baseline']); }
echo json_encode(compact('direct','rows'),JSON_THROW_ON_ERROR);
