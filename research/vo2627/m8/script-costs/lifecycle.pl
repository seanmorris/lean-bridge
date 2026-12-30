# Memory, failure recovery and cleanup of the installed distribution in one
# fresh Perl process.
#
#   perl lifecycle.pl ROUTE FIRST WIDTH
#
# It reads the process's own memory from /proc/self/status at each stage,
# runs the six cases of timing.pl 100 times and then in thousands, reading
# the memory after each thousand, to see whether it grows (VO_THOUSANDS says
# how many thousands, 1 unless set),
# provokes six kinds of failure and checks after each that the next read
# works, times the six cases before and after the failures, copies and roots
# the widest tree the package accepts twice, and ends by closing everything.
use strict;
use warnings;
use Config;
use JSON::PP;
use Time::HiRes qw(clock_gettime CLOCK_MONOTONIC);

sub now { clock_gettime(CLOCK_MONOTONIC) }
sub since { int((now() - $_[0]) * 1e9 + 0.5) }
sub memory {
    open my $status, '<', '/proc/self/status' or die $!;
    my %kb = map { /^(VmRSS|VmHWM|RssAnon|RssFile):\s+(\d+) kB$/ ? ($1 => $2 + 0) : () } <$status>;
    return (rssKb => $kb{VmRSS}, peakKb => $kb{VmHWM}, anonKb => $kb{RssAnon}, fileKb => $kb{RssFile});
}
my ($route, $order, $width) = @ARGV;
my (@stages, $session, $loaded);
sub stage {
    my ($owners, $slots) = $session ? $session->counts : ();
    push @stages, {stage => $_[0], memory(), owners => $owners, slots => $slots,
        live => $loaded ? LeanBridge::Probe::_live() + 0 : undef};
}
stage('start');
require LeanBridge::Probe;
$loaded = 1;
stage('loaded');
sub n { Math::BigInt->new($_[0]) }
sub leaves { LeanBridge::Probe::Tree::Children->new(xs => [map { LeanBridge::Probe::Tree::Leaf->new(n => n($_)) } 1 .. $_[0]]) }
sub total { my $sum = 0; $sum += $_->n->numify for @{$_[0]}; $sum }
$session = LeanBridge::Probe::Session->new;
stage('opened');
my $tree = leaves(128);
my $first = LeanBridge::Probe::tree($tree);
die "first copy" unless @{$first->xs} == 128 && !grep { $first->xs->[$_]->n != $_ + 1 } 0 .. 127;
undef $first;
my $root = $session->tree($tree);
stage('first');

sub leaf {
    my ($parent, $index) = @_;
    my $child = $parent->child($index);
    my $n = eval { $child->snapshot->n->numify };
    my $error = $@;
    $child->close;
    die $error if $error;
    return $n;
}
my @names = qw(one_copy one_fresh one_existing scan_copy scan_snapshot scan_children);
my %cases = (
    one_copy => sub { LeanBridge::Probe::tree($tree)->xs->[63]->n->numify },
    one_fresh => sub {
        my $parent = $session->tree($tree);
        my $n = eval { leaf($parent, 63) };
        my $error = $@;
        $parent->close;
        die $error if $error;
        return $n;
    },
    one_existing => sub { leaf($root, 63) },
    scan_copy => sub { total(LeanBridge::Probe::tree($tree)->xs) },
    scan_snapshot => sub { total($root->snapshot->xs) },
    scan_children => sub { my $sum = 0; $sum += leaf($root, $_) for 0 .. 127; $sum },
);
sub steady {
    my ($owners, $slots) = $session->counts;
    die "left something open" unless $owners == 1 && $slots == 1 && LeanBridge::Probe::_live() == 0;
}
# Run every case once and return its time. Each answer is checked.
sub round {
    my %times;
    for my $j (0 .. 5) {
        my $start = now();
        my $total = $cases{$names[$j]}->();
        $times{$names[$j]} = since($start);
        die "$names[$j] gave $total" unless $total == ($j < 3 ? 64 : 8256);
        steady();
    }
    return \%times;
}
sub medians {
    my @rows = @_;
    return {map { my $name = $_; $name => (sort { $a <=> $b } map { $_->{$name} } @rows)[@rows / 2] } @names};
}

round() for 1 .. 100;
stage('worked');
my @readings = ({memory()}->{anonKb});
for (1 .. ($ENV{VO_THOUSANDS} // 1)) {
    round() for 1 .. 1000;
    push @readings, {memory()}->{anonKb};
}
my $growth = {rounds => 1000, anonKb => \@readings};
my $before = medians(map { round() } 1 .. 9);

# Failures. After each one a read of leaf 64 must work, and the package
# must hold exactly what it held before.
my @recovery;
sub failure {
    my ($name, $attempt) = @_;
    my $start = now();
    my %outcome = $attempt->();
    my $elapsed = since($start);
    $start = now();
    my $answer = $cases{one_existing}->();
    my $recovered = since($start);
    die "$name: the next read gave $answer" unless $answer == 64;
    steady();
    push @recovery, {case => $name, %outcome, failureNs => $elapsed, nextReadNs => $recovered};
}
# The status in the error a refused call dies with.
sub status {
    my $ok = eval { $_[0]->(); 1 };
    die "accepted" if $ok;
    return $@ =~ /status=(\d+)/ ? $1 + 0 : $@ =~ /limit/ ? 2 : die "no status in: $@";
}
failure('a value the package refuses', sub {
    my $bad = LeanBridge::Probe::CheckedNat->new(item => n(1), count => n(0));
    return (status => status(sub { LeanBridge::Probe::checked($bad) }));
});
failure('a tree one step too deep', sub {
    my $deep = LeanBridge::Probe::Tree::Leaf->new(n => n(7));
    $deep = LeanBridge::Probe::Tree::Children->new(xs => [$deep]) for 1 .. 64;
    return (status => status(sub { LeanBridge::Probe::tree($deep) }));
});
failure('allocations that fail during a copy', sub {
    my $failed = 0;
    while (1) {
        LeanBridge::Probe::_fail_copy($failed);
        my $result = eval { LeanBridge::Probe::tree($tree) };
        my $error = $@;
        LeanBridge::Probe::_fail_copy(-1);
        if (!$error) {
            die "wrong copy" unless total($result->xs) == 8256;
            last;
        }
        die "unexpected: $error" unless $error =~ /status=3/ && LeanBridge::Probe::_live() == 0;
        ++$failed;
    }
    return (status => 3, failures => $failed);
});
failure('an allocation that fails for a new root', sub {
    LeanBridge::Probe::_fail($$session, 0);
    my $seen = eval { status(sub { $session->tree($tree) }) };
    my $error = $@;
    LeanBridge::Probe::_fail($$session, -1);
    die $error if $error;
    return (status => $seen);
});
failure('a borrow used after its owner closed', sub {
    my $parent = $session->tree($tree);
    my $child = $parent->child(0);
    $parent->close;
    return (status => status(sub { $child->snapshot }));
});
failure('an error raised inside a visit block', sub {
    eval { $root->visit(sub { die "raised inside\n" }) };
    my $message = $@;
    chomp $message;
    return (raised => $message);
});
my $after = medians(map { round() } 1 .. 9);

# The widest tree this distribution copies and roots, which widest.pl found
# in a process of its own. One more leaf must be refused here too.
my $low = $width;
# That tree twice, to see whether the memory the first pass leaves with the
# process is used again by the second.
my @large;
for my $pass (1, 2) {
    my $wide = leaves($low);
    my $start = now();
    my $sum = total(LeanBridge::Probe::tree($wide)->xs);
    my $copy = since($start);
    $start = now();
    my $big = $session->tree($wide);
    my $rooted = since($start);
    $start = now();
    my $seen = total($big->snapshot->xs);
    my $snapshot = since($start);
    stage("wide$pass");
    $big->close;
    undef $wide;
    push @large, {leaves => $low, copySum => $sum, snapshotSum => $seen, copyNs => $copy, rootNs => $rooted, snapshotNs => $snapshot};
    stage("wide${pass}Closed");
    steady();
}

my $refusal = '';
{
    my $wider = leaves($low + 1);
    die "one more leaf was accepted" if eval { LeanBridge::Probe::tree($wider); 1 };
    ($refusal = $@) =~ s/ at \S+ line \d+\.\n\z//;
    steady();
}
my $widest = {leaves => $low, refusedAt => $low + 1, refusal => $refusal};

$root->close;
undef $tree;
stage('closed');
$session->close;
undef $session;
push @stages, {stage => 'destroyed', memory(), owners => undef, slots => undef, live => LeanBridge::Probe::_live() + 0};
print JSON::PP->new->canonical->encode({
    route => $route, first => $order, perl => sprintf('%vd', $^V) . ($Config{useithreads} ? '-threaded' : '-unthreaded'),
    stages => \@stages, growth => $growth, widest => $widest, large => \@large, recovery => \@recovery, before => $before, after => $after,
    final => {live => LeanBridge::Probe::_live() + 0, destroy => 0},
}), "\n";
