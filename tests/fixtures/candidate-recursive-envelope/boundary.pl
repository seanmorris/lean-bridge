use strict;
use warnings;
use Cwd qw(abs_path);
use JSON::PP;
use Scalar::Util qw(refaddr);
use LeanBridge::Recursive ();

sub wrap {
    return LeanBridge::Recursive::Envelope->new(tree => shift, alternatives => [],
        fallback => undef, outcome => LeanBridge::Recursive::Err->new('unused'), marker => undef);
}
sub round_trip {
    my ($depth) = @_;
    my $tree = LeanBridge::Recursive::Tree::Branch->new(children => []);
    $tree = LeanBridge::Recursive::Tree::Branch->new(children => [$tree]) for 1 .. $depth;
    my $input = wrap($tree);
    my $answer = LeanBridge::Recursive::envelope($input);
    die "aliased envelope" if refaddr($answer) == refaddr($input);
    my ($actual, $original) = ($answer->tree, $input->tree);
    for my $i (reverse 0 .. $depth) {
        die "changed or aliased tree" unless ref($actual) eq 'LeanBridge::Recursive::Tree::Branch'
            && refaddr($actual) != refaddr($original) && @{$actual->children} == ($i ? 1 : 0);
        ($actual, $original) = ($actual->children->[0], $original->children->[0]) if $i;
    }
    return $depth;
}
my $empty = round_trip(0);
my $nested = round_trip(12);
my $bad = wrap(LeanBridge::Recursive::Tree::Branch->new(children => []));
push @{$bad->tree->children}, $bad->tree;
my $ok = eval { LeanBridge::Recursive::envelope($bad); 1 };
my $error = $@;
@{$bad->tree->children} = ();
die "expected the public call to reject a cyclic tree: $error" if $ok || $error !~ /cycl/i;
my $recovered = round_trip(0);
print JSON::PP->new->canonical->encode({empty => $empty, nested => $nested, cycle => 'rejected',
    recovered => $recovered, api => abs_path($INC{'LeanBridge/Recursive.pm'}), runtime => abs_path($INC{'LeanBridge/Runtime.pm'})}), "\n";
