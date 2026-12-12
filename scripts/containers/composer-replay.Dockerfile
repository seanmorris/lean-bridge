# Compiler-free consumer for the glibc 2.38 native PHP packages.
FROM ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends composer php8.3-cli php8.3-common php8.3-mbstring php8.3-zip unzip \
    && apt-get clean \
    && rm -f /var/lib/apt/lists/*Packages* /var/lib/apt/lists/*Translation*
