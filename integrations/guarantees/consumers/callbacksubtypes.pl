use strict;
use warnings;
use Test::More;
use Math::BigInt;
use Scalar::Util qw(refaddr);
use LeanBridge::Callbacksubtypes;

sub n { Math::BigInt->new($_[0]) }
sub descriptor {
    LeanBridge::Callbacksubtypes::Runtime::Callback->new(code => $_[0], recovery => $_[1])
}
sub failure (&) {
    my $success = eval { $_[0]->(); 1 };
    die "expected failure\n" if $success;
    return $@;
}
sub issue {
    my $error = shift;
    return [$error->code, $error->argument, $error->path];
}
my $calls = 0;
my $callback = sub {
    ++$calls;
    my $nested = LeanBridge::Callbacksubtypes::make_closure(n(0));
    my $answer = $nested->call_checked($_[0]);
    $nested->close;
    return $calls == 1 ? n(0) : $answer->copy->binc;
};
my $bad = descriptor($callback, n(0));
my $error = failure { LeanBridge::Callbacksubtypes::InputChecks::call_host($bad) };
isa_ok($error, 'LeanBridge::Callbacksubtypes::Checked::Error');
is_deeply(issue($error), ['validation.callback.recovery', 0, ['recovery']], 'bad recovery');
$error = failure { LeanBridge::Callbacksubtypes::Checked::call_host($bad) };
is($error->code, 'validation.callback.recovery', 'checked call also rejects');
my $ready = descriptor($callback, n(1));
LeanBridge::Callbacksubtypes::InputChecks::call_host($ready);
is($calls, 0, 'preflight never calls the user');
$error = failure { LeanBridge::Callbacksubtypes::Checked::call_host($ready) };
is_deeply(issue($error), ['validation.callback.result', 0, ['result']], 'bad reply after reentry');
is($calls, 1, 'no retry');
is(LeanBridge::Callbacksubtypes::Checked::call_host($ready)->bstr, '2', 'good reply after failure');
is($calls, 2, 'called once more');
my $sentinel = bless {}, 'ApplicationError';
my $throws = descriptor(sub { die $sentinel }, n(1));
$error = failure { LeanBridge::Callbacksubtypes::Checked::call_host($throws) };
is(refaddr($error), refaddr($sentinel), 'same exception object');
for my $wrong ($callback, descriptor($callback, "1"), bless({code => 3, recovery => n(1)}, ref($ready))) {
    $error = failure { LeanBridge::Callbacksubtypes::InputChecks::call_host($wrong) };
    ok(!ref($error), 'binding error is not a failed predicate');
}
is($calls, 2, 'bad inputs did not run the callback');
$ready->{recovery}->bzero;
$error = failure { LeanBridge::Callbacksubtypes::Checked::call_host($ready) };
is($error->code, 'validation.callback.recovery', 'mutation checked at use');
is($calls, 2, 'mutation stopped the callback');
my $mixed = LeanBridge::Callbacksubtypes::make_mixed_closure(n(0));
$error = failure { $mixed->call_checked(n(9), n(0)) };
is_deeply(issue($error), ['validation.closure.argument', 1, []], 'second argument');
is($mixed->call_checked(n(9), n(4))->bstr, '4', 'closure recovers');
$mixed->close; $mixed->close;
ok($mixed->closed, 'closed twice');
$error = failure { $mixed->call_checked(n(9), n(4)) };
ok(!ref($error), 'closed lease is not a failed predicate');
my $container = LeanBridge::Callbacksubtypes::make_container_closure(n(0));
my $zero = LeanBridge::Callbacksubtypes::Some->new(n(0));
$error = failure { $container->call_checked([undef, $zero]) };
is_deeply(issue($error), ['validation.closure.argument', 0, [1, 'value']], 'nested path');
is($container->call_checked([undef]), undef, 'nested closure recovers');
$container->close;
ok($container->closed, 'nested closure closed');
my $good = descriptor(sub { $_[0]->copy->binc }, n(1));
is(LeanBridge::Callbacksubtypes::call_host($good)->bstr, '2', 'ordinary call');
$error = failure { LeanBridge::Callbacksubtypes::call_host($bad) };
ok(!ref($error), 'ordinary error unchanged');
my $ok = LeanBridge::Callbacksubtypes::Ok->new($zero);
my $nested = descriptor(sub { die "never" }, $ok);
$error = failure { LeanBridge::Callbacksubtypes::InputChecks::call_host_container($nested) };
is($error->code, 'validation.callback.recovery', 'nested recovery');
done_testing;
