let pkgs = (builtins.getFlake (toString ../.)).inputs.nixpkgs.legacyPackages.x86_64-linux;
in builtins.mapAttrs (_: package: package.version) {
  inherit (pkgs) jdk22_headless dotnet-sdk_8 maven ruby_3_3 nodejs_22 php82 python3 perl gmp;
  gcc = pkgs.stdenv.cc.cc;
  composer = pkgs.php82Packages.composer;
}
