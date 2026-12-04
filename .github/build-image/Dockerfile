# The container the packages are built in (package.yml): the oldest Ubuntu
# releases run on, with the build tools, so a build does not install them each
# time (docs/spec/12-stack-packaging.md). package.yml makes and pushes it when
# this file changes, tagged by its hash.
FROM ubuntu:22.04
LABEL org.opencontainers.image.source=https://github.com/tebben/yaa
RUN apt-get update \
	&& apt-get install --yes --no-install-recommends \
		binutils ca-certificates curl g++ git make python3 rpm unzip xz-utils \
	&& rm -rf /var/lib/apt/lists/*
