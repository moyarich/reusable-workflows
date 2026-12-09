set -euo pipefail
case "$SOURCE" in
  checkout:current) mode=current; value="" ;;
  registry:npm:*)
    mode=registry
    value="${SOURCE#registry:npm:}"
    [[ "$value" == latest || "$value" =~ ^[0-9]+\.[0-9]+\.[0-9]+([-+][0-9A-Za-z.+-]+)?$ ]] || exit 1
    ;;
  checkout:upstream\;*)
    mode=upstream
    spec="${SOURCE#checkout:upstream;}"
    kind="${spec%%:*}"
    ref="${spec#*:}"
    case "$kind" in
      sha) [[ "$ref" =~ ^[0-9a-fA-F]{40}$ ]] || exit 1; value="$ref" ;;
      branch|tag)
        [[ "$ref" =~ ^[A-Za-z0-9][A-Za-z0-9._/-]*$ && "$ref" != *..* ]] || exit 1
        if [[ "$kind" == branch ]]; then value="refs/heads/$ref"; else value="refs/tags/$ref"; fi
        ;;
      *) echo "::error::Invalid Workspace Tools Git reference"; exit 1 ;;
    esac
    ;;
  *) echo "::error::Invalid Workspace Tools source"; exit 1 ;;
esac
printf 'mode=%s\nvalue=%s\n' "$mode" "$value" >> "$GITHUB_OUTPUT"
