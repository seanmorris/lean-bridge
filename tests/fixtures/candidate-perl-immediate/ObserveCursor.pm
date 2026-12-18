package ObserveCursor;
use strict;
use warnings;
use Cwd qw(abs_path);
use Digest::SHA;
use JSON::PP;
my ($prefix, $output);
my $parent = $$;
sub import {
    shift;
    die 'observer arguments' unless @_ == 2;
    ($prefix, $output) = @_;
}
sub digest {
    open my $file, '<:raw', $_[0] or die "hash $_[0]: $!";
    return Digest::SHA->new(256)->addfile($file)->hexdigest;
}
END {
    return if $? || $$ != $parent;
    return if exists($INC{'threads.pm'}) && threads->tid;
    die 'observer not configured' unless defined $output;
    my %modules;
    for my $name (sort grep { m{\ALeanBridge/} } keys %INC) {
        my $path = abs_path($INC{$name});
        die "missing module: $name" unless defined $path;
        $modules{$name} = {path => $path, sha256 => digest($path)};
    }
    for my $name (qw(Runtime Dials)) {
        die "module not loaded: $name" unless exists $modules{"LeanBridge/$name.pm"};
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
