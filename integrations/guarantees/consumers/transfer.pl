use strict;
use warnings;
use Math::BigInt;
use Test::More;
use LeanBridge::Transfer;
use Scalar::Util qw(refaddr);

my $initial = LeanBridge::Runtime::_snapshot()->{live_identities};
my $ticket = LeanBridge::Transfer::new_ticket(Math::BigInt->new(42), "receipt");
my $alias = $ticket;
my $kept = $ticket->retain;
my $payload = LeanBridge::Transfer::Payload->new(count => Math::BigInt->new(-1), bytes => "abc");
my $fake = bless {}, ref($ticket);
eval { LeanBridge::Transfer::InputChecks::retain_ticket($fake) };
ok($@, "forged wrapper rejected");
eval { LeanBridge::Transfer::InputChecks::bundle($ticket, undef, [$alias], [], $payload) };
ok($@, "cannot transfer the same owner twice");
eval { LeanBridge::Transfer::bundle($ticket, undef, [$alias], [], $payload) };
ok($@, "ordinary call rejects duplicate owner");
ok(!$ticket->closed, "failed transfer preserves ticket");
for (1..5) { LeanBridge::Transfer::InputChecks::retain_ticket($ticket) }
is(LeanBridge::Transfer::serial($ticket), 42, "checks did not move the input");
my $moved = LeanBridge::Transfer::retain_ticket($ticket);
ok($alias->closed, "handoff closes the alias");
is(LeanBridge::Transfer::serial($moved), 42, "moved ticket");
is(LeanBridge::Transfer::serial($kept), 42, "independent retain");
eval { LeanBridge::Transfer::InputChecks::retain_ticket($alias) };
like($@, qr/closed|expired|status=4/, "preflight rejects an expired owner");
my $box = LeanBridge::Transfer::Bundle->new(
    primary => $moved, spare => undef, peers => [$moved], history => [], payload => $payload
);
my ($escaped, $retained, $closed);
my $calls = 0;
my $sentinel = bless {}, "ClientError";
my $fail = sub {
    ++$calls;
    $closed = $moved->closed;
    $escaped = $_[0]->primary;
    $retained = $escaped->retain;
    die $sentinel;
};
LeanBridge::Transfer::InputChecks::callback_record($box, $fail);
is($calls, 0, "check never calls the callback");
ok(!$moved->closed, "group still open");
eval { LeanBridge::Transfer::callback_record($box, $fail) };
my $error = $@;
is(refaddr($error), refaddr($sentinel), "original callback exception");
is($calls, 1, "one invocation");
ok($closed && $moved->closed, "consumption precedes callback failure");
ok($escaped->closed, "borrow cannot escape");
is(LeanBridge::Transfer::serial($retained), 42, "retained callback argument survives");
$_->close for ($ticket, $moved, $kept, $retained);
is(LeanBridge::Runtime::_snapshot()->{live_identities}, $initial, "released all leases");
done_testing;
