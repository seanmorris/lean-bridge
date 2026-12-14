use strict;
use warnings;
use JSON::PP;
use Math::BigInt;
use Scalar::Util qw(refaddr);
use LeanBridge::CallbackSubtypes;

my ($checks, $rejected, $calls) = (0, 0, 0);
sub check { die "Subtype boundary: $_[1]\n" unless $_[0]; ++$checks }
sub n { Math::BigInt->new($_[0]) }
sub rejects {
    my ($run, $pattern) = @_;
    my $ok = eval { $run->(); 1 }; my $error = $@;
    check(!$ok && length("$error") && "$error" =~ $pattern, 'typed rejection');
    ++$rejected; return $error;
}
sub descriptor {
    LeanBridge::CallbackSubtypes::Runtime::Callback->new(code => $_[0], recovery => $_[1]);
}
sub some { LeanBridge::CallbackSubtypes::Some->new($_[0]) }
sub ok { LeanBridge::CallbackSubtypes::Ok->new($_[0]) }
my $huge = n(2)->bpow(130)->badd(2);
my $closure = LeanBridge::CallbackSubtypes::make_closure(n(0));
check($closure->call($huge)->bstr eq $huge->bstr, 'positive has no artificial upper bound');
rejects(sub { $closure->call(n(0)) }, qr/checked|refinement|constructor/);
rejects(sub { $closure->call(n(-1)) }, qr/Nat cannot be negative/);
rejects(sub { $closure->call(1) }, qr/Math::BigInt/);
check($closure->call(n(1))->bstr eq '1', 'recovery after rejected argument');

rejects(sub { LeanBridge::CallbackSubtypes::call_host(descriptor(sub { ++$calls; n(1) }, n(0))) }, qr/checked|refinement|constructor/);
check($calls == 0, 'invalid recovery prevents callback entry');
rejects(sub { LeanBridge::CallbackSubtypes::call_host(descriptor(sub { ++$calls; n(0) }, n(1))) }, qr/checked|refinement|constructor/);
check($calls == 1, 'invalid reply calls host once');
check(LeanBridge::CallbackSubtypes::call_host(descriptor(sub { ++$calls; $huge }, n(1)))->bstr eq $huge->bstr, 'large positive host and enclosing export result');
check($huge->bstr eq n(2)->bpow(130)->badd(2)->bstr, 'host result remains unchanged');

my $nested_calls = 0;
rejects(sub { LeanBridge::CallbackSubtypes::call_host_container(descriptor(sub { ++$nested_calls; ok(some(n(1))) }, ok(some(n(0))))) }, qr/checked|refinement|constructor/);
check($nested_calls == 0, 'nested recovery refused before callback entry');
rejects(sub { LeanBridge::CallbackSubtypes::call_host_container(descriptor(sub { ++$nested_calls; ok(some(n(0))) }, ok(some(n(1))))) }, qr/checked|refinement|constructor/);
check($nested_calls == 1, 'nested invalid result calls once');
my $nested = LeanBridge::CallbackSubtypes::call_host_container(descriptor(sub {
    ++$nested_calls; check(!defined($_[0]), 'nested None argument'); return ok(some($huge));
}, ok(some(n(1)))));
check(ref($nested) eq 'LeanBridge::CallbackSubtypes::Ok' && ref($nested->value) eq 'LeanBridge::CallbackSubtypes::Some' && $nested->value->value->bstr eq $huge->bstr, 'nested positive recovery');

my $container = LeanBridge::CallbackSubtypes::make_container_closure(n(0));
rejects(sub { $container->call([some(n(0))]) }, qr/checked|refinement|constructor/);
check(!defined($container->call([some($huge), undef])), 'nested valid positive accepted');
my $sentinel = bless({}, 'PerlSubtypeBoundaryException');
my $error = rejects(sub { LeanBridge::CallbackSubtypes::call_host(descriptor(sub { die $sentinel }, n(1))) }, qr/PerlSubtypeBoundaryException/);
check(ref($error) && refaddr($error) == refaddr($sentinel), 'original exception identity');
check(LeanBridge::CallbackSubtypes::call_host(descriptor(sub { $_[0] }, n(1)))->bstr eq '1', 'recovery after exception');
for my $value ($closure, $container) {
    $value->close; $value->close; check($value->closed, 'idempotent close');
}
rejects(sub { $closure->call(n(1)) }, qr/closed/);
print JSON::PP->new->canonical->encode({schemaVersion => 1, checks => $checks, calls => $calls, nestedCalls => $nested_calls, rejected => $rejected}), "\n";
