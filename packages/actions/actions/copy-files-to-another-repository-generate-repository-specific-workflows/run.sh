args=(--config "$CALLER_CONFIG"
  --source-root source-workflows
  --repository "$DEST_REPO" --workflow "$SELECTED_WORKFLOW"
  --output "$RUNNER_TEMP/generated"
  --existing-files "$RUNNER_TEMP/existing-workflows.json")
mkdir -p "$RUNNER_TEMP/generated"
node "$GITHUB_ACTION_PATH/../cli/index.mjs" copy-workflow "${args[@]}" | tee "$RUNNER_TEMP/generated-workflows.json"
