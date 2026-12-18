package ObserveProviders;
use strict;
use warnings;
use Cwd qw(abs_path);
use Digest::SHA;
use JSON::PP;

# Preload observation only: the original program still runs as main, so its
# unless (caller) entry point and all original public checks actually execute.
my ($component, $prefix, $output);
sub import {
    shift;
    die 'observer arguments' unless @_ == 3;
    ($component, $prefix, $output) = @_;
}
sub digest {
    open my $file, '<', $_[0] or die "hash $_[0]: $!";
    binmode $file;
    return Digest::SHA->new(256)->addfile($file)->hexdigest;
}
END {
    # Preserve the actual application's failure rather than replacing its error.
    return if $?;
    die 'observer not configured' unless defined $output;
    my %modules;
    for my $name ('LeanBridge/Runtime.pm', ($component =~ s/::/\//gr) . '.pm') {
        die "module not loaded: $name" unless exists $INC{$name};
        my $path = abs_path($INC{$name});
        $modules{$name} = {path => $path, sha256 => digest($path)};
    }
    open my $maps, '<', '/proc/self/maps' or die "maps: $!";
    my %native;
    while (<$maps>) {
        next unless /\s(\/[^\n]+)$/;
        my $path = $1;
        next unless $path =~ /(?:\/LeanBridge\/|\/lib(?:lean|Lean))/;
        next unless $path =~ /\.so(?:\.\d+)*$/;
        $native{$path} = 1;
    }
    my $executable = abs_path('/proc/self/exe');
    my $record = {schemaVersion => 1, executable => {path => $executable, sha256 => digest($executable)},
        modules => \%modules, native => [map {{path => $_, sha256 => digest($_)}} sort keys %native]};
    open my $out, '>', $output or die "observation: $!";
    print {$out} JSON::PP->new->canonical->encode($record), "\n";
    close $out or die "observation close: $!";
}
1;
