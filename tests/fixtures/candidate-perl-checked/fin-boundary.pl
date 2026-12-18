use strict;
use warnings;
use JSON::PP;
use Math::BigInt;
use Scalar::Util qw(refaddr);
use LeanBridge::ReviewedCallbacks;

my ($checks, $rejected, $calls) = (0, 0, 0);
sub check { die "Fin boundary: $_[1]\n" unless $_[0]; ++$checks }
sub n { Math::BigInt->new($_[0]) }
sub rejects {
    my ($run, $pattern) = @_;
    my $ok = eval { $run->(); 1 }; my $error = $@;
    check(!$ok && length("$error") && "$error" =~ $pattern, 'typed rejection');
    ++$rejected; return $error;
}
sub descriptor {
    LeanBridge::ReviewedCallbacks::Runtime::Callback->new(code => $_[0], recovery => $_[1]);
}
my $huge = n(2)->bpow(130)->badd(2);
my $factor = $huge->copy;
my $scale = LeanBridge::ReviewedCallbacks::scaler($factor);
check($scale->call(n(0))->bstr eq '0', 'lower bound');
check($scale->call(n(9))->bstr eq $huge->copy->bmul(9)->bstr, 'unbounded Nat factor');
rejects(sub { $scale->call(n(10)) }, qr/Fin 10/);
rejects(sub { $scale->call(n(-1)) }, qr/Nat cannot be negative/);
rejects(sub { $scale->call(2) }, qr/Math::BigInt/);
check($scale->call(n(2))->bstr eq $huge->copy->bmul(2)->bstr, 'recovery');
check($factor->bstr eq $huge->bstr, 'input factor unchanged');

my $counter = LeanBridge::ReviewedCallbacks::counter(n(9));
check($counter->call($huge)->bstr eq $huge->copy->badd(9)->bmod(10)->bstr, 'large counter input');
my $digits = LeanBridge::ReviewedCallbacks::digits(undef);
check($digits->call([n(2), n(0)])->bstr eq '6', 'nested upper valid digit');
rejects(sub { $digits->call([n(3)]) }, qr/Fin 3/);
check($digits->call([])->bstr eq '0', 'nested recovery');

my $tiles = LeanBridge::ReviewedCallbacks::tiles(undef);
my $tile = LeanBridge::ReviewedCallbacks::Tile->new(digit => n(4), count => $huge->copy);
check($tiles->call([$tile])->bstr eq $huge->copy->badd(400)->bstr, 'large copied record payload');
check($tile->digit->bstr eq '4' && $tile->count->bstr eq $huge->bstr, 'record input unchanged');
my $bad = LeanBridge::ReviewedCallbacks::Tile->new(digit => n(5), count => n(0));
rejects(sub { $tiles->call([$bad]) }, qr/Fin 5/);
check($tiles->call([$tile])->bstr eq $huge->copy->badd(400)->bstr, 'record recovery');

rejects(sub { LeanBridge::ReviewedCallbacks::visit(descriptor(sub { ++$calls; n(0) }, 0)) }, qr/Math::BigInt/);
check($calls == 0, 'invalid recovery refused before callback entry');
rejects(sub { LeanBridge::ReviewedCallbacks::visit(sub { ++$calls; n(0) }) }, qr/callback/);
check($calls == 0, 'missing descriptor refused before callback entry');
my $sum = LeanBridge::ReviewedCallbacks::visit(descriptor(sub {
    ++$calls; check($_[0] >= n(0) && $_[0] < n(5), 'host receives bounded value'); return $_[0];
}, n(0)));
check($sum->bstr eq '10' && $calls == 5, 'all five host calls');
my $sentinel = bless({}, 'PerlFinBoundaryException');
my $error = rejects(sub { LeanBridge::ReviewedCallbacks::visit(descriptor(sub { die $sentinel }, n(0))) }, qr/PerlFinBoundaryException/);
check(ref($error) && refaddr($error) == refaddr($sentinel), 'original exception identity');
check(LeanBridge::ReviewedCallbacks::visit(descriptor(sub { $_[0] }, n(0)))->bstr eq '10', 'recovery after exception');
for my $closure ($scale, $counter, $digits, $tiles) {
    $closure->close; $closure->close; check($closure->closed, 'idempotent close');
}
rejects(sub { $scale->call(n(1)) }, qr/closed/);
print JSON::PP->new->canonical->encode({schemaVersion => 1, checks => $checks, calls => $calls, rejected => $rejected}), "\n";
