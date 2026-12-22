use strict;
use warnings;
use Test::More;
use Math::BigInt;
use POSIX ();
use Config;
use LeanBridge::Borrow;

my $initial = LeanBridge::Runtime::_snapshot()->{live_identities};
my $owner = LeanBridge::Borrow::new_ticket(Math::BigInt->new(42), "receipt");
my $alias = $owner->share;
LeanBridge::Borrow::InputChecks::retain_ticket($owner);
my $view = LeanBridge::Borrow::retain_ticket($owner);
my $child = LeanBridge::Borrow::retain_ticket($view);
my $retained = $view->retain;
ok($owner->get->same_identity($view->get), "view refers to the original");
my $pid = fork();
die "fork failed: $!" unless defined $pid;
if ($pid == 0) {
    eval { LeanBridge::Borrow::InputChecks::retain_ticket($owner) };
    POSIX::_exit($@ =~ /initiating process/ ? 0 : 1);
}
waitpid($pid, 0);
is($?, 0, "a child process cannot use the parent's owner");
if (($Config{useithreads} // '') eq 'define') {
    require threads;
    my $worker = threads->create(sub {
        eval { LeanBridge::Borrow::InputChecks::retain_ticket($owner) };
        return $@ =~ /initiating process and Perl interpreter thread/ ? 1 : 0;
    });
    ok($worker->join, "a cloned interpreter cannot use the original owner");
} else {
    is(LeanBridge::Borrow::serial($view->get), 42, "parent still has the ticket");
}
eval { LeanBridge::Borrow::InputChecks::transfer_ticket($view) };
like($@, qr/status=1/, "can't move a view");
eval { LeanBridge::Borrow::transfer_ticket($view) };
like($@, qr/status=1/, "ordinary call can't move it either");
for my $borrow ($owner, $alias, $view) {
    eval { LeanBridge::Borrow::InputChecks::mixed_ticket($borrow, $owner) };
    like($@, qr/status=1/, "can't borrow and move the same ticket");
    eval { LeanBridge::Borrow::mixed_ticket($borrow, $owner) };
    like($@, qr/status=1/, "rejected call preserves owner");
}
LeanBridge::Borrow::InputChecks::transfer_ticket($owner);
is(LeanBridge::Borrow::serial($child->get), 42, "still valid after check");
ok(!$alias->closed, "shared lease still live");
my $moved = LeanBridge::Borrow::transfer_ticket($owner);
ok($alias->closed && $owner->closed, "both aliases closed");
ok($view->closed && $child->closed, "nested views expired");
is(LeanBridge::Borrow::serial($retained->get), 42, "retained view survives");
is(LeanBridge::Borrow::serial($moved->get), 42, "new owner works");
eval { LeanBridge::Borrow::InputChecks::retain_ticket($child) };
like($@, qr/status=4/, "expired view rejected");
my $empty = LeanBridge::Borrow::copy_value([], parameter_of => ["bundle", 2]);
LeanBridge::Borrow::InputChecks::move_array($empty);
ok(!$empty->closed, "empty array also has an owner");
$empty->close;
eval { LeanBridge::Borrow::move_array($empty) };
like($@, qr/status=4/, "call checks liveness again");
$_->close for ($alias, $owner, $view, $child, $retained, $moved);
is(LeanBridge::Runtime::_snapshot()->{live_identities}, $initial, "no leases left");
done_testing;
