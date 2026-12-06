import type { Data, Kind, Tag } from "./store";

export function categoryLabels(categories: Tag[]) {
  const byId = new Map(categories.map((tag) => [tag.id, tag]));
  return categories.map((tag) => {
    const parent = tag.parent ? byId.get(tag.parent) : undefined;
    return parent ? { ...tag, name: parent.name + " / " + tag.name, bg: parent.bg, color: parent.color } : tag;
  });
}

export function changeAssignments(data: Data, kind: Kind, source: string, target: string,
  selectedEntries: Set<string>, selectedSubscriptions: Set<string>, recategorize: boolean, clearPayee: boolean): Data {
  function apply<T extends Data["entries"][number] | Data["subscriptions"][number]>(row: T): T {
    if (recategorize) return { ...row, general: target, specific: clearPayee ? "" : row.specific };
    if (kind !== "context") return { ...row, [kind]: target };
    return { ...row, context: [...new Set(row.context.flatMap((id) => id === source ? (target ? [target] : []) : [id]))] };
  }
  return { ...data,
    entries: data.entries.map((e) => selectedEntries.has(e.id) ? apply(e) : e),
    subscriptions: data.subscriptions.map((s) => selectedSubscriptions.has(s.id) ? apply(s) : s),
  };
}
