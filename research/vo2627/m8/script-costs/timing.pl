# Measure the installed distribution in a fresh Perl process: the workload
# of ../python/timing.py, case for case.
#
#   perl timing.pl ROUTE OFFSET FIRST
#
# The tree has 128 leaves numbered 1 to 128. Three cases read leaf 64, three
# read all 128 leaves. Every case checks its answer, 64 or 8,256, and that
# the package holds one owner and nothing else afterwards. OFFSET rotates
# the order of the cases. FIRST names the library this build linked first.
use strict;
use warnings;
use Config;
use JSON::PP;
use Time::HiRes qw(clock_gettime CLOCK_MONOTONIC);

sub now { clock_gettime(CLOCK_MONOTONIC) }
sub since { int((now() - $_[0]) * 1e9 + 0.5) }
my ($route, $offset, $order) = @ARGV;
my $start = now();
require LeanBridge::Probe;
my $loaded = since($start);
my $tree = LeanBridge::Probe::Tree::Children->new(
    xs => [map { LeanBridge::Probe::Tree::Leaf->new(n => Math::BigInt->new($_)) } 1 .. 128]);
$start = now();
my $session = LeanBridge::Probe::Session->new;
my $opened = since($start);
$start = now();
my $first = LeanBridge::Probe::tree($tree);
my $copied = since($start);
die "first copy" unless @{$first->xs} == 128 && !grep { $first->xs->[$_]->n != $_ + 1 } 0 .. 127;
$start = now();
my $root = $session->tree($tree);
my $created = since($start);

# A borrowed child of a view, closed before the answer returns.
sub leaf {
    my ($parent, $index) = @_;
    my $child = $parent->child($index);
    my $n = eval { $child->snapshot->n->numify };
    my $error = $@;
    $child->close;
    die $error if $error;
    return $n;
}
sub total { my $sum = 0; $sum += $_->n->numify for @{$_[0]}; $sum }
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
my @rounds;
for my $k (0 .. 11) {
    my @row;
    for my $i (0 .. 5) {
        my $j = ($i + $k + $offset) % 6;
        $start = now();
        my $total = $cases{$names[$j]}->();
        my $elapsed = since($start);
        die "$names[$j] gave $total" unless $total == ($j < 3 ? 64 : 8256);
        my ($owners, $slots) = $session->counts;
        die "left something open" unless $owners == 1 && $slots == 1 && LeanBridge::Probe::_live() == 0;
        push @row, [$names[$j], $elapsed, $total];
    }
    push @rounds, \@row if $k >= 3;
}
$root->close;
my ($owners, $slots, $passes, $snapshots) = $session->counts;
die "an owner is left" unless $owners == 0 && $slots == 0;
$start = now();
$session->close;
my $closed = since($start);
print JSON::PP->new->canonical->encode({
    route => $route, first => $order, perl => sprintf('%vd', $^V) . ($Config{useithreads} ? '-threaded' : '-unthreaded'),
    load => $loaded, open => $opened, firstCopy => $copied, root => $created, close => $closed, rounds => \@rounds,
    final => {owners => $owners + 0, slots => $slots + 0, passes => $passes + 0, snapshots => $snapshots + 0},
}), "\n";
