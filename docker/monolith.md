# Monolith: prebuilt binary instead of a cargo build

The Dockerfile in this branch downloads the official prebuilt monolith binary
from the [monolith GitHub releases](https://github.com/Y2Z/monolith/releases),
pinned and checksum-verified like yt-dlp and s6-overlay, instead of compiling
it with `cargo install` in a `rust:1-bookworm` builder stage.

## Why it was added

The Karakeep image is built locally on a NAS with an Intel i3-N305 (8
threads). In July 2026, building the image there ran for more than 30 minutes
and was stopped because it appeared stuck. The culprit was the
`monolith_builder` stage. The first version of this change (July 2026, on top
of v0.32.0) replaced it with a download of the prebuilt `v2.10.1` binary,
which removed the problem.

## What made the build slow

At the time, the upstream Dockerfile ran `cargo install monolith --locked`
without a version, which installed monolith `v2.10.1`. Since `v2.8.2`
(September 2024), monolith's default features included `vendored-openssl`,
so the build pulled in `openssl-src` and compiled OpenSSL from C sources
(Perl configure script, then make). On a low-power CPU this takes a long time
while cargo prints little more than a progress bar, and the stage competes
for CPU and memory with the Node stages that BuildKit runs in parallel. That
combination is the most likely explanation for the apparent hang; it was not
investigated further at the time.

## Why it matters less now

- monolith `v2.11.1` (October 2026) dropped the OpenSSL requirement and
  switched to `rustls` (with `aws-lc-rs`). `vendored-openssl` is now an empty,
  deprecated feature.
- Upstream Karakeep pins monolith (`2.11.7` at the time of writing) and
  verifies all downloaded binaries since #3273.

Measured on the same NAS on 2026-12-12, from a pruned build cache, building
the `aio` target of `upstream/main` (v0.36.0 + 4 commits):

| Variant | Total | Monolith |
|---|---|---|
| Upstream (`cargo install monolith` 2.11.7) | 3m17s | 37s rust image pull + 139s compile, in parallel with other stages |
| This change (prebuilt 2.11.7) | 2m50s | 2.6s download |

The cargo stage still costs about 3 minutes of CPU, but it overlaps with the
Node stages, so the whole build is only about 27 seconds faster. That is not
enough to propose the change upstream, whose contribution rules ask for fixes
to problems hit on a real instance. The change is kept for local builds: it
skips the rust image (disk and bandwidth) and the compile (CPU on a small NAS),
and it applies cleanly on top of v0.36.0.

## Bumping monolith

1. Pick the release and set `MONOLITH_VERSION` (without the `v`).
2. Take the sha256 of `monolith-cli-linux-x86_64` and
   `monolith-cli-linux-aarch64` from the release page, or:

   ```sh
   gh api repos/Y2Z/monolith/releases/tags/v<version> \
     --jq '.assets[] | select(.name | test("cli-linux-(x86_64|aarch64)$")) | "\(.name) \(.digest)"'
   ```

3. Download both files and check them with `sha256sum` before updating the
   `MONOLITH_LINUX_*_SHA256` build args.

The asset names have changed several times (`monolith-gnu-linux-*` up to
`v2.11.2`, `monolith-linux-*` in `v2.11.3`–`v2.11.4`, `monolith-cli-linux-*`
since `v2.11.5`), so check them when bumping.

## Test runs

Both runs used `build.sh` from the test branches: prune the BuildKit cache,
then build the `aio` target with `--progress=plain` and summarise the log.

With this change:

```
== Summary
Image:   karakeep-local:20261212-2209-buildtest-monolith
Commit:  buildtest-monolith @ a0f8587e
Cache:   pruned before build
Host:    Intel(R) Core(TM) i3-N305, 8 threads
Result:  OK
Total:   2m50s

Slowest steps (BuildKit runs stages in parallel, so these overlap):
      78.3 s  [workers_deps 1/1] RUN CI=true pnpm deploy --node-linker=isolated --legacy --filter @karakeep/worker
      49.5 s  [aio_builder  4/18] RUN apt-get update     && apt-get install --no-install-recommends -y         ca-
      43.5 s  [base 24/24] RUN pnpm install --frozen-lockfile
      32.5 s  [web_builder 5/5] RUN (cd apps/web && pnpm exec next build --experimental-build-mode compile)
      25.9 s  [base  4/24] RUN apt-get update     && apt-get install --no-install-recommends -y         make
       5.3 s  [base  1/24] FROM docker.io/library/node:24-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b
       4.2 s  [aio_builder  9/18] RUN case amd64 in         "amd64")  YTDLP_FILE=yt-dlp_linux;         YTDLP_SHA25
       3.7 s  [aio_builder 12/18] COPY --link --from=workers_deps /prod/workers /app/apps/workers

Monolith steps:
      2.6s  [aio_builder  8/18] RUN case amd64 in         "amd64")  MONOLITH_ARCH=x86_64;  MONOLITH_SHA256=fda15

Image size: 1383 MB
monolith --version: monolith 2.11.7
```

Upstream baseline:

```
== Summary
Image:   karakeep-local:20261212-2214-buildtest-baseline
Commit:  buildtest-baseline @ ecfad8c4
Cache:   pruned before build
Host:    Intel(R) Core(TM) i3-N305, 8 threads
Result:  OK
Total:   3m17s

Slowest steps (BuildKit runs stages in parallel, so these overlap):
     138.9 s  [monolith_builder 2/2] RUN apt-get update     && apt-get install --no-install-recommends -y
      80.5 s  [workers_deps 1/1] RUN CI=true pnpm deploy --node-linker=isolated --legacy --filter @karakeep/worker
      71.9 s  [aio_builder  4/18] RUN apt-get update     && apt-get install --no-install-recommends -y         ca-
      61.2 s  [base 24/24] RUN pnpm install --frozen-lockfile
      43.3 s  [web_builder 5/5] RUN (cd apps/web && pnpm exec next build --experimental-build-mode compile)
      39.2 s  [base  4/24] RUN apt-get update     && apt-get install --no-install-recommends -y         make
      36.9 s  [monolith_builder 1/2] FROM docker.io/library/rust:1-bookworm@sha256:e8e9a26557403bec5a37ba8b0c3f57e
       3.7 s  [aio_builder 12/18] COPY --link --from=workers_deps /prod/workers /app/apps/workers

Monolith steps:
     36.9s  [monolith_builder 1/2] FROM docker.io/library/rust:1-bookworm@sha256:e8e9a26557403bec5a37ba8b0c3f57e
    138.9s  [monolith_builder 2/2] RUN apt-get update     && apt-get install --no-install-recommends -y
      0.1s  [aio_builder  9/18] COPY --link --from=monolith_builder /usr/local/cargo/bin/monolith /usr/local/bin

Image size: 1383 MB
monolith --version: monolith 2.11.7
```
