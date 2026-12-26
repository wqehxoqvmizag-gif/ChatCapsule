export function around<T extends { id: string; }>(items: Iterable<T>, anchorId: string, radius = 40): T[] {
    const unique = new Map<string, T>();
    for (const item of items) {
        if (typeof item?.id === "string" && /^\d+$/.test(item.id)) unique.set(item.id, item);
    }
    const records = [...unique.values()].sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
    const i = records.findIndex(m => m.id === anchorId);
    return i < 0 ? [] : records.slice(Math.max(0, i - radius), i + radius + 1);
}

export function cachedArray<T>(cache: unknown): T[] {
    if (!cache || typeof cache !== "object") return [];
    const items = (cache as { _array?: unknown; })._array;
    return Array.isArray(items) ? items : [];
}
