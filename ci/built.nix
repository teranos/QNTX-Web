# The built workflow. .github/workflows/built.yml is emitted from this and is
# never edited by hand:
#   nix eval --json --file ci/built.nix | jq . > .github/workflows/built.yml
#
# "Mycelia owned in the way that Mycelia will update itself, and the rest without needing the rest"
# 「[Opus 5.5] Each commit of main, and each pull request's head, is a tree mycelia puts on a」
# 「[Opus 5.5] machine that serves this page beside its node (T, k): dist/ built, and the dev」
# 「[Opus 5.5] server compiled to qntx-web, which serves dist/ and relays the node as `bun run」
# 「[Opus 5.5] dev` does, with QNTX_WEB_BUILT set so it builds and watches nothing. It is put on」
# 「[Opus 5.5] built-main, or built-pull-<number>, as QNTX-Web-x86_64-linux-<commit>.tar.gz, and」
# 「[Opus 5.5] head names the newest (Ground-Institute/mycelia stands.d).」
let
  release = "\${{ github.event_name == 'pull_request' && format('built-pull-{0}', github.event.pull_request.number) || 'built-main' }}";
  commit = "\${{ github.event.pull_request.head.sha || github.sha }}";
  ours = "(github.event_name == 'push' || github.event.pull_request.head.repo.full_name == github.repository)";

  treeOf = { arch, runner, bun, name, heads }: {
    inherit name;
    "if" = "github.event.action != 'closed' && ${ours}";
    runs-on = runner;
    env = {
      COMMIT = commit;
      RELEASE = release;
      GH_TOKEN = "\${{ github.token }}";
      GH_REPO = "\${{ github.repository }}";
    };
    steps = [
      {
        name = "Checkout repository";
        uses = "actions/checkout@v5";
        "with".ref = commit;
      }

      {
        name = "Set up Bun";
        uses = "oven-sh/setup-bun@v2";
        "with".bun-version = "1.3.9";
      }

      {
        name = "The tree";
        run = ''
          bun install --frozen-lockfile
          bun run build
          mkdir tree
          # 「[Opus 5.5] baseline: T's i5-2500S has no AVX2, and bun-linux-x64's qntx-web died there」
          # 「[Opus 5.5] at its first instruction of it (SIGILL, 2026-12-13).」
          bun build --compile --target=${bun} dev-server.ts --outfile tree/qntx-web
          cp -R dist tree/dist
          printf '%s\n' "$COMMIT" > tree/commit
          tar -czf "QNTX-Web-${arch}-linux-$COMMIT.tar.gz" -C tree .
          ls -l "QNTX-Web-${arch}-linux-$COMMIT.tar.gz"
        '' + (if heads then ''
          # "we want Mycelia to own"
          # 「[Opus 5.6] A Mac's tree, built here as well: Bun writes the program for a Mac on Linux, and mycelia signs」
          # 「[Opus 5.6] it where it puts it (Ground-Institute/mycelia app.d signTree).」
          mkdir mac
          bun build --compile --target=bun-darwin-arm64 dev-server.ts --outfile mac/qntx-web
          cp -R dist mac/dist
          printf '%s\n' "$COMMIT" > mac/commit
          tar -czf "QNTX-Web-aarch64-macos-$COMMIT.tar.gz" -C mac .
          ls -l "QNTX-Web-aarch64-macos-$COMMIT.tar.gz"
          bun ci/page/apart.ts dist page
          (cd page && zip -q -r "../QNTX-Web-page-$COMMIT.zip" .)
          ls -l "QNTX-Web-page-$COMMIT.zip"
        '' else "");
      }

      # 「[Opus 5.5] Opened on a Debian with no Bun and nothing built, it serves the page and」
      # 「[Opus 5.5] relays what it does not hold to the node it is told of.」
      {
        name = "It serves the page from the tree, opened where nothing was built";
        run = ''
          mkdir opened
          tar -xzf "QNTX-Web-${arch}-linux-$COMMIT.tar.gz" -C opened
          test "$(cat opened/commit)" = "$COMMIT"
          docker run --rm -v "$PWD/opened":/web:ro -w /web \
            -e QNTX_WEB_BUILT=1 -e FRONTEND_PORT=8820 -e QNTX_BACKEND=http://127.0.0.1:8770 -e HOME=/tmp \
            debian:trixie-slim bash -c '
              test ! -e /nix
              if command -v bun; then exit 1; fi
              /web/qntx-web > /tmp/web.log 2>&1 &
              for i in $(seq 1 30); do
                exec 3<>/dev/tcp/127.0.0.1/8820 2>/dev/null && break
                sleep 1
              done
              printf "GET / HTTP/1.0\r\nHost: localhost\r\n\r\n" >&3
              page=$(cat <&3)
              cat /tmp/web.log
              case "$page" in
                *"200 OK"*"__DEV__"*) echo "qntx-web serves the page from the tree" ;;
                *) echo "$page" | head -20; exit 1 ;;
              esac
            '
        '';
      }

      {
        name = "On the release a machine asks";
        run = ''
          if ! gh release view "$RELEASE" > /dev/null 2>&1; then
            gh release create "$RELEASE" --prerelease --target "$COMMIT" --title "$RELEASE" \
              --notes "QNTX-Web for x86_64 and arm64 Linux and an arm64 Mac as a tree for each commit, and head naming the newest: what mycelia puts on a machine that serves this page." || gh release view "$RELEASE" > /dev/null
          fi
          gh release upload "$RELEASE" "QNTX-Web-${arch}-linux-$COMMIT.tar.gz" --clobber
        '' + (if heads then ''
          gh release upload "$RELEASE" "QNTX-Web-page-$COMMIT.zip" "QNTX-Web-aarch64-macos-$COMMIT.tar.gz" --clobber
          printf '%s\n' "$COMMIT" > head
          gh release upload "$RELEASE" head --clobber
          gh release view "$RELEASE" --json assets --jq '.assets | map(select(.name != "head")) | sort_by(.createdAt) | reverse | .[24:] | .[].name' |
            while read -r old; do gh release delete-asset "$RELEASE" "$old" --yes; done
        '' else "");
      }
    ];
  };
in
{
  name = "Built";

  concurrency = {
    group = "built-\${{ github.event.pull_request.number || github.ref_name }}";
    cancel-in-progress = false;
  };

  on = {
    push.branches = [ "main" ];
    pull_request.types = [ "opened" "synchronize" "reopened" "closed" ];
  };

  permissions.contents = "write";

  jobs.tree = treeOf {
    name = "QNTX-Web, as a tree a machine is put";
    arch = "x86_64";
    runner = "ubuntu-latest";
    bun = "bun-linux-x64-baseline";
    heads = true;
  };

  # 「[Opus 5.6] An arm64 machine's tree, built and opened on one. head waits for the x86_64 tree alone: an arm64」
  # 「[Opus 5.6] machine that asks before its own is there keeps what stands, and asks again.」
  jobs.tree-arm = treeOf {
    name = "QNTX-Web, as a tree an arm64 machine is put";
    arch = "aarch64";
    runner = "ubuntu-24.04-arm";
    bun = "bun-linux-arm64";
    heads = false;
  };

  # 「[Opus 5.6] main's page, on the static sites that stand for it at Azure. A repository that names none has no such job.」
  jobs.page = {
    name = "main's page, where it is served apart from its node";
    needs = "tree";
    "if" = "github.event_name == 'push' && vars.PAGES_AT_AZURE == 'yes'";
    runs-on = "ubuntu-latest";
    timeout-minutes = 10;
    permissions = {
      contents = "read";
      id-token = "write";
    };
    steps = [
      {
        name = "Checkout repository";
        uses = "actions/checkout@v5";
        "with".ref = commit;
      }

      {
        name = "The page is put, and served as it was built";
        env = {
          COMMIT = commit;
          RELEASE = release;
          GH_TOKEN = "\${{ github.token }}";
          PAGES = "\${{ secrets.AZURE_PAGES }}";
          AZURE_CLIENT = "\${{ secrets.AZURE_CLIENT }}";
          AZURE_TENANT = "\${{ secrets.AZURE_TENANT }}";
        };
        run = ''
          gh release download "$RELEASE" --pattern "QNTX-Web-page-$COMMIT.zip"
          unzip -q "QNTX-Web-page-$COMMIT.zip" -d page
          ci/page/put.sh page
        '';
      }
    ];
  };

  # 「[Opus 5.6] And at Google, for G (ci/page/put-google.sh). A repository that names none has no such job.」
  jobs.page-at-google = {
    name = "main's page, where it is served at Google";
    needs = "tree";
    "if" = "github.event_name == 'push' && vars.PAGES_AT_GOOGLE == 'yes'";
    runs-on = "ubuntu-latest";
    timeout-minutes = 10;
    permissions = {
      contents = "read";
      id-token = "write";
    };
    steps = [
      {
        name = "Checkout repository";
        uses = "actions/checkout@v5";
        "with".ref = commit;
      }

      {
        name = "The page is put, and served as it was built";
        env = {
          COMMIT = commit;
          RELEASE = release;
          GH_TOKEN = "\${{ github.token }}";
          SITE = "\${{ secrets.GOOGLE_PAGE }}";
          PROVIDER = "\${{ secrets.GOOGLE_PROVIDER }}";
          ACCOUNT = "\${{ secrets.GOOGLE_ACCOUNT }}";
        };
        run = ''
          gh release download "$RELEASE" --pattern "QNTX-Web-page-$COMMIT.zip"
          unzip -q "QNTX-Web-page-$COMMIT.zip" -d page
          ci/page/put-google.sh page
        '';
      }
    ];
  };

  # 「[Opus 5.5] A pull request that closed: its release goes, so a machine that followed it」
  # 「[Opus 5.5] finds no head there and follows main again.」
  jobs.over = {
    name = "a closed pull request's trees go";
    "if" = "github.event_name == 'pull_request' && github.event.action == 'closed' && github.event.pull_request.head.repo.full_name == github.repository";
    runs-on = "ubuntu-latest";
    env = {
      RELEASE = release;
      GH_TOKEN = "\${{ github.token }}";
      GH_REPO = "\${{ github.repository }}";
    };
    steps = [
      {
        name = "The release of the pull request is deleted";
        run = ''gh release delete "$RELEASE" --cleanup-tag --yes 2>/dev/null || echo "$RELEASE was not there"'';
      }
    ];
  };
}
