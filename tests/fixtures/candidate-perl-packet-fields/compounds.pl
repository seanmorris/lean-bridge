use strict;
use warnings;
use LeanBridge::Compounds;

sub packet {
    return LeanBridge::Compounds::Packet->new(choice => undef,
        products => [[$_[0], "a\0"], [LeanBridge::Compounds::true(), 'Z']], rows => [], nested => $_[1]);
}
for my $pair ([0, 1], [4294967295, 0]) {
    for my $tag ('Ok', 'Err') {
        my $class = 'LeanBridge::Compounds::'.$tag;
        my $input = packet($pair->[0], $class->new(undef));
        my $out = LeanBridge::Compounds::transform($input);
        die 'bad result field' unless ref($out->nested) eq $class && !defined($out->nested->value);
        die 'bad tuple field' unless $out->products->[0][0] == $pair->[1] && $out->products->[0][1] eq "a\0!" &&
            !$out->products->[1][0] && $out->products->[1][1] eq 'Z';
        $out->products->[0][1] = 'changed'; die 'borrowed tuple' unless $input->products->[0][1] eq "a\0";
    }
}
for my $field ('products','nested') {
    my $bad = packet(0, LeanBridge::Compounds::Ok->new(undef)); $bad->{$field} = [];
    my $ok = eval { LeanBridge::Compounds::transform($bad); 1 };
    die "invalid $field accepted or wrong error: $@" if $ok || $@ !~ /Prod|tuple|Ok|Err|Except|Result/i;
}
my $good = LeanBridge::Compounds::transform(packet(41,LeanBridge::Compounds::Err->new(undef)));
die 'compound recovery' unless $good->products->[0][0] == 42 && ref($good->nested) eq 'LeanBridge::Compounds::Err';
print "packet-result:Ok,Err;tuple:0->1,max->0;invalid-result/tuple:rejected;recovered:42\n";
