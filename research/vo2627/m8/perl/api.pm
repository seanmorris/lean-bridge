package LeanBridge::Probe;
use XSLoader;
our $VERSION = '0.001';
XSLoader::load(__PACKAGE__, $VERSION);
END { _shutdown() if defined &_shutdown }

package LeanBridge::Probe::Session;
sub CLONE_SKIP { 1 }
sub new {
    my ($class) = @_;
    my $id = LeanBridge::Probe::_open();
    return bless \$id, $class;
}
sub counts { my $s=shift; LeanBridge::Probe::_counts($$s) }
sub close  { my $s=shift; LeanBridge::Probe::_destroy($$s) }
sub DESTROY { local $@; eval { $_[0]->close } }
sub _root {
    my ($session, $site, $value) = @_;
    my $view = bless [$session, $site], 'LeanBridge::Probe::View';
    $view->[2] = LeanBridge::Probe::_start($$session, $site, $value);
    return $view;
}
sub checked      { $_[0]->_root(1, $_[1]) }
sub tree         { $_[0]->_root(2, $_[1]) }
sub entries      { $_[0]->_root(3, $_[1]) }
sub nested       { $_[0]->_root(4, $_[1]) }
sub entry_trees  { $_[0]->_root(5, $_[1]) }
sub hash_trees   { $_[0]->_root(6, $_[1]) }
sub nested_trees { $_[0]->_root(7, $_[1]) }

package LeanBridge::Probe::Handle;
sub CLONE_SKIP { 1 }
sub _token {
    die "Expired handle (status=5)" unless defined $_[0][2];
    return $_[0][2];
}
sub _run {
    my ($self, $op, $argument, $other) = @_;
    my ($session,$site) = @$self;
    my $token = $self->_token;
    my $operand;
    if ($op==5 || $op==8 || $op==9) {
        die "Foreign operand (status=5)" unless ref($other) eq 'LeanBridge::Probe::View'
            && $other->[0] == $session;
        $operand = $other->_token;
    }
    my $child = ($op==3 || $op==4) && ($site==3 || $site==5 || $site==6);
    my $out = bless [$session, $child ? 2 : $site],
        $op==10 ? 'LeanBridge::Probe::Ticket' : 'LeanBridge::Probe::View';
    $out->[2] = LeanBridge::Probe::_operate($$session, $site, $token, $op, $argument, $operand);
    undef $self->[2] if $op==10 || $op==11;
    return $out;
}
sub close {
    my ($self) = @_;
    return unless defined $self->[2];
    my $session = $self->[0];
    LeanBridge::Probe::_close($$session, $self->[2]);
    undef $self->[2];
}
sub DESTROY { local $@; eval { $_[0]->close } }

package LeanBridge::Probe::Ticket;
our @ISA = ('LeanBridge::Probe::Handle');
sub take { $_[0]->_run(11) }

package LeanBridge::Probe::View;
our @ISA = ('LeanBridge::Probe::Handle');
sub snapshot {
    my ($self) = @_;
    my $session = $self->[0];
    return LeanBridge::Probe::_snapshot($$session, $self->[1], $self->_token);
}
sub info {
    my ($self) = @_;
    my $session = $self->[0];
    return LeanBridge::Probe::_info($$session, $self->_token);
}
sub visit {
    my ($self,$callback) = @_;
    die "Expected callback" unless ref($callback) eq 'CODE';
    my $session = $self->[0];
    LeanBridge::Probe::_visit($$session,$self->_token,sub { $callback->($self) });
}
sub retain          { $_[0]->_run(1) }
sub pass_back       { $_[0]->_run(2) }
sub child           { $_[0]->_run(3, $_[1]) }
sub lookup          { $_[0]->_run(4, $_[1]) }
sub insert          { $_[0]->_run(5, $_[1], $_[2]) }
sub remove          { $_[0]->_run(6, $_[1]) }
sub replace_fields  { $_[0]->_run(7, $_[1]) }
sub replace_element { $_[0]->_run(8, $_[1], $_[2]) }
sub replace_variant { $_[0]->_run(9, undef, $_[1]) }
sub transfer        { $_[0]->_run(10) }
1;
