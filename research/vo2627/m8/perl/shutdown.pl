use strict;
use warnings;
use LeanBridge::Probe;

my $s=LeanBridge::Probe::Session->new;
my $leaf=LeanBridge::Probe::Tree::Leaf->new(n=>Math::BigInt->new(17));
my $input=LeanBridge::Probe::Tree::Children->new(xs=>[$leaf]);
my $root=$s->tree($input);
my $child=$root->child(0);
die "Snapshot" unless $child->snapshot->n==17;
END {
    die "Lost references" unless defined($root) && defined($child);
    my ($owners,$slots)=$s->counts;
    die "Missing owners" unless $owners==1 && $slots==2;
    $s->close;
    print "released\n";
}
$child->visit(sub {exit 9}) if $ARGV[0] eq 'exit';
