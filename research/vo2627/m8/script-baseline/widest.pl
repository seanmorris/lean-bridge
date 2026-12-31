# Find the widest tree the installed Perl distribution copies and roots.
#
#   perl widest.pl
#
# The package itself accepts a tree of 65,535 leaves. The Perl adapter
# charges its own storage against 16 MiB for each call and can refuse
# earlier. This search runs in a process of its own, so that the memory it
# uses does not count in lifecycle.pl.
use strict;
use warnings;
use JSON::PP;
use LeanBridge::Probe;

sub leaves { LeanBridge::Probe::Tree::Children->new(xs => [map { LeanBridge::Probe::Tree::Leaf->new(n => Math::BigInt->new($_)) } 1 .. $_[0]]) }
sub total { my $sum = 0; $sum += $_->n->numify for @{$_[0]}; $sum }
my $session = LeanBridge::Probe::Session->new;
sub accepts {
    my $count = $_[0];
    my $wide = leaves($count);
    my $sum = $count * ($count + 1) / 2;
    my $ok = eval {
        die "wrong copy" unless total(LeanBridge::Probe::tree($wide)->xs) == $sum;
        my $view = $session->tree($wide);
        my $seen = total($view->snapshot->xs);
        $view->close;
        die "wrong snapshot" unless $seen == $sum;
        1;
    };
    my $error = $ok ? '' : $@;
    die $error if $error =~ /wrong/;
    my ($owners, $slots) = $session->counts;
    die "left something open" unless $owners == 0 && $slots == 0 && LeanBridge::Probe::_live() == 0;
    return ($ok, $error);
}
my ($low, $high, $refusal) = (128, 65536, 'the package accepts no more than 65,535');
die "128 leaves refused" unless (accepts($low))[0];
while ($high - $low > 1) {
    my $middle = int(($low + $high) / 2);
    my ($ok, $error) = accepts($middle);
    if ($ok) { $low = $middle } else { ($high, $refusal) = ($middle, $error) }
}
$refusal =~ s/ at \S+ line \d+\.\n\z//;
$session->close;
print JSON::PP->new->canonical->encode({leaves => $low, refusedAt => $high, refusal => $refusal}), "\n";
