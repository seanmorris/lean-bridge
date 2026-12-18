use strict;
use warnings;
use Scalar::Util qw(refaddr);
use LeanBridge::Variants;

sub signal { return LeanBridge::Variants::Signal::Data->new(count => $_[0], label => 'edge'); }
sub packet {
    return LeanBridge::Variants::Packet->new(current => signal($_[0]), events => $_[1], fallback => undef, modes => []);
}
sub echo_packet {
    return LeanBridge::Variants::echo_nested(LeanBridge::Variants::Nested::Packet->new(value => $_[0]))->value;
}
for my $n (0, 1, 3) {
    my $input = packet(4294967295, [map { signal($_) } 1..$n]);
    my $out = echo_packet($input);
    die 'wrong current' unless ref($out->current) eq 'LeanBridge::Variants::Signal::Data' && $out->current->count == 4294967295;
    die 'aliased current' if refaddr($input->current) == refaddr($out->current);
    @{$input->events} = (); $input->{current} = LeanBridge::Variants::Signal::Idle->new();
    die 'borrowed packet' unless $out->current->count == 4294967295 && @{$out->events} == $n;
    for my $i (0..$n-1) { die 'event ordering' unless $out->events->[$i]->count == $i+1; }
}
for my $field ('current', 'events') {
    my $inner = packet(1, []); my $outer = LeanBridge::Variants::Nested::Packet->new(value => $inner);
    $inner->{$field} = $field eq 'current' ? 7 : [7];
    my $ok = eval { LeanBridge::Variants::echo_nested($outer); 1 };
    die "invalid $field accepted or wrong error: $@" if $ok || $@ !~ /constructor|record field|Signal|variant/i;
}
die 'variant recovery' unless echo_packet(packet(42, []))->current->count == 42;
print "packet-events:0,1,3;current:4294967295;invalid-current/events:rejected;recovered:42\n";
