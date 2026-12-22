use v5.36;
use Test::More;
use Math::BigInt;
use LeanBridge::Timers;

sub n ($value) { Math::BigInt->new($value) }
my $triple = LeanBridge::Timers::later(n(14));
isa_ok($triple, 'Future');
is($triple->get->bstr, '42', 'delayed result');
is(LeanBridge::Timers::compute('ok')->get, 'ok!', 'worker result');

my $start = LeanBridge::Timers::start_checked(!!1, !!0, 'refused');
eval { $start->get };
my $error = $@;
isa_ok($error, 'LeanBridge::Timers::Error::start_checked');
is($error->payload, 'refused', 'declared failure to start');
my $answer = LeanBridge::Timers::start_checked(!!0, !!1, 'bad data')->get;
isa_ok($answer, 'LeanBridge::Timers::Err');
is($answer->value, 'bad data', 'an Err value does not fail the future');

my $cursor = LeanBridge::Timers::series(n(7), n(3), n(2), !!0, !!0, !!0, 'invalid');
is(LeanBridge::Timers::opens()->bstr, '0', 'a cursor waits for the first pull');
my ($first) = $cursor->next->get;
isa_ok($first, 'LeanBridge::Timers::Ok');
is($first->value->bstr, '7', 'first item');
my ($second) = $cursor->next->get;
isa_ok($second, 'LeanBridge::Timers::Err');
is($second->value, 'invalid', 'an Err item does not close the cursor');
eval { my @third = $cursor->next->get };
$error = $@;
isa_ok($error, 'LeanBridge::Timers::StepError::series');
is($error->payload, 'invalid', 'same payload but this pull failed');
$cursor->close;
is(LeanBridge::Timers::closes()->bstr, '1', 'failed cursor closed once');

my $units = LeanBridge::Timers::units(n(1));
is_deeply([$units->next->get], [undef], 'one Unit');
is_deeply([$units->next->get], [], 'end of stream');
is(LeanBridge::Timers::immediate(n(41))->get->bstr, '42', 'fresh task after failure');
done_testing;
