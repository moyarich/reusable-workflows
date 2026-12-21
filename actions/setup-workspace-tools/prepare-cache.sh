set -euo pipefail

key=""
value="$VALUE"
# Never reuse caller worktrees, mutable registry tags, or custom builds. Cache
# only installations from trusted default-branch runs (set by the caller).
if [[ "$CACHE_ALLOWED" == true && "$BUILD_COMMAND" == "npm run build --workspace @moyarich/workspace-tools" ]]; then
  case "$MODE" in
    upstream)
      if [[ "$value" == refs/* ]]; then
        # Resolve mutable branch/tag names before restoring or building. For
        # annotated tags use the peeled commit rather than the tag object.
        refs="$(git -c http.extraheader="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GH_TOKEN" | base64 -w0)" ls-remote --exit-code https://github.com/moyarich/reusable-workflows.git "$value" "$value^{}")"
        value="$(awk -v ref="$value" '$2 == ref { direct=$1 } $2 == ref "^{}" { peeled=$1 } END { print (peeled != "" ? peeled : direct) }' <<< "$refs")"
      fi
      [[ "$value" =~ ^[a-fA-F0-9]{40}$ ]] || { echo "::error::Workspace Tools source did not resolve to a commit"; exit 1; }
      value="${value,,}"
      ;;
    registry)
      if [[ "$value" == latest ]]; then
        echo "Workspace Tools cache disabled for the mutable npm latest tag."
      fi
      ;;
  esac
  if [[ "$MODE" == upstream || ( "$MODE" == registry && "$value" != latest ) ]]; then
    # The immutable source identifies the checkout/lockfile; include the
    # runner image, architecture and actual Node/npm runtime for installed
    # dependencies. Increment the schema prefix if the cache layout changes.
    digest="$(MODE="$MODE" VALUE="$value" NPM_VERSION="$(npm --version)" node --input-type=module -e '
      import { createHash } from "node:crypto";
      const e = process.env;
      const identity = JSON.stringify([
        e.MODE, e.VALUE, e.RUNNER_OS, e.RUNNER_ARCH, e.ImageOS,
        process.platform, process.arch, process.version, process.versions.modules,
        e.NPM_VERSION
      ]);
      console.log(createHash("sha256").update(identity).digest("hex"));
    ')"
    key="workspace-tools-v1-$digest"
    echo "Workspace Tools cache identity: $MODE $value ($key)"
  fi
fi

printf 'value=%s\nkey=%s\n' "$value" "$key" >> "$GITHUB_OUTPUT"

