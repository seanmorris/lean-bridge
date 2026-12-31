# What Perl alone keeps after building, copying and dropping a wide tree
# twice. No package is loaded. lifecycle.pl reads its memory the same way,
# so the two can be compared.
#
#   perl control.pl WIDTH
use strict;
use warnings;
use Config;
use JSON::PP;
use Math::BigInt;
use Storable qw(dclone);

sub memory {
    open my $status, '<', '/proc/self/status' or die $!;
    my %kb = map { /^(VmRSS|VmHWM|RssAnon|RssFile):\s+(\d+) kB$/ ? ($1 => $2 + 0) : () } <$status>;
    return (rssKb => $kb{VmRSS}, peakKb => $kb{VmHWM}, anonKb => $kb{RssAnon}, fileKb => $kb{RssFile});
}
my $width = $ARGV[0];
my @stages;
push @stages, {stage => 'start', memory()};
for my $pass (1, 2) {
    # The same shape the distribution's classes have: a hash per node.
    my $wide = {xs => [map { {n => Math::BigInt->new($_)} } 1 .. $width]};
    # A deep copy made by Perl stands in for the two values the distribution returns.
    for (1, 2) {
        my $sum = 0;
        $sum += $_->{n}->numify for @{dclone($wide)->{xs}};
        die "wrong sum" unless $sum == $width * ($width + 1) / 2;
    }
    push @stages, {stage => "wide$pass", memory()};
    undef $wide;
    push @stages, {stage => "wide${pass}Closed", memory()};
}
print JSON::PP->new->canonical->encode({
    perl => sprintf('%vd', $^V) . ($Config{useithreads} ? '-threaded' : '-unthreaded'), leaves => $width + 0, stages => \@stages,
}), "\n";
