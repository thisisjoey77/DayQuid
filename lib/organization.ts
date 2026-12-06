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

export function groupPayeeCategories(data: Data) {
  const categoryIds = new Set(data.general.map((category) => category.id));
  const usage = new Map<string, Set<string>>();
  for (const { specific, general } of [...data.entries, ...data.subscriptions]) {
    if (!specific) continue;
    const categories = usage.get(specific) ?? new Set<string>();
    categories.add(categoryIds.has(general) ? general : "");
    usage.set(specific, categories);
  }

  const byCategory = new Map<string, Tag[]>();
  const mixed: Tag[] = [];
  const unused: Tag[] = [];
  for (const payee of data.specific) {
    if (payee.archived) continue;
    const categories = usage.get(payee.id);
    if (!categories) unused.push(payee);
    else if (categories.size > 1) mixed.push(payee);
    else {
      const category = categories.values().next().value ?? "";
      const payees = byCategory.get(category) ?? [];
      payees.push(payee);
      byCategory.set(category, payees);
    }
  }
  return { byCategory, mixed, unused };
}

export function planPayeeCategories(data: Data, payeeIds: string[], category: string) {
  const activePayees = new Set(data.specific.filter((payee) => !payee.archived).map((payee) => payee.id));
  const selected = new Set(payeeIds.filter((id) => activePayees.has(id)));
  if (category && !data.general.some((tag) => tag.id === category && !tag.archived)) {
    return { entries: [], subscriptions: [] };
  }
  return {
    entries: data.entries.filter((entry) => selected.has(entry.specific) && entry.general !== category),
    subscriptions: data.subscriptions.filter((entry) => selected.has(entry.specific) && entry.general !== category),
  };
}
