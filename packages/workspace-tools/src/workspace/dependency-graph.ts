/** Return the selected nodes and their transitive local dependencies. */
export function dependencyClosure(
  roots: Iterable<string>,
  dependencies: (name: string) => readonly string[] | undefined,
): Set<string> {
  const selected = new Set<string>();
  function include(name: string) {
    if (selected.has(name)) return;
    const local = dependencies(name);
    if (!local) return;
    selected.add(name);
    for (const dependency of local) include(dependency);
  }
  for (const root of roots) include(root);
  return selected;
}

/** Build dependency-first levels. Map insertion order is the depth-first publish order. */
export function dependencyLevels(
  dependencies: ReadonlyMap<string, readonly string[]>,
  cycleMessage: (name: string) => string,
): Map<string, number> {
  const levels = new Map<string, number>();
  const visiting = new Set<string>();
  function level(name: string): number {
    const known = levels.get(name);
    if (known !== undefined) return known;
    if (visiting.has(name)) throw Error(cycleMessage(name));
    visiting.add(name);
    let depth = 0;
    for (const dependency of dependencies.get(name) ?? []) {
      if (dependencies.has(dependency))
        depth = Math.max(depth, level(dependency) + 1);
    }
    visiting.delete(name);
    levels.set(name, depth);
    return depth;
  }
  for (const name of dependencies.keys()) level(name);
  return levels;
}
