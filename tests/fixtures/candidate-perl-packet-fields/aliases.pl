use strict;
use warnings;
use Scalar::Util qw(refaddr);
use LeanBridge::Aliases;

sub packet {
    return LeanBridge::Aliases::Packet->new(count => $_[0], text => "p\0", rows => [[], [7]],
        maybe => undef, outcome => LeanBridge::Aliases::Ok->new([1, 'abc']));
}
for my $pair ([0, 1], [4294967295, 0]) {
    my $input = packet($pair->[0]);
    my $out = LeanBridge::Aliases::change_packet($input);
    die 'copied alias field' unless $out->count == $pair->[1] && $input->count == $pair->[0] && refaddr($out) != refaddr($input);
    $input->{count} = 12;
    die 'alias count borrowed' unless $out->count == $pair->[1];
}
my $bad = packet(0); $bad->{count} = -1;
my $ok = eval { LeanBridge::Aliases::change_packet($bad); 1 };
die 'invalid alias accepted or wrong error' if $ok || $@ !~ /unsigned integer|UInt32|out of range/i;
die 'alias recovery' unless LeanBridge::Aliases::change_packet(packet(41))->count == 42;
print "packet-count:0->1,max->0;invalid:rejected;recovered:42\n";
