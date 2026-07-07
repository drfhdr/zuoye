type ListQueryValue = number | string | null | undefined;

export type CursorListQuery = {
  status?: string | null;
  cursor?: string | null;
  limit?: number | null;
};

export const buildQueryString = (params: Record<string, ListQueryValue>): string => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    query.set(key, String(value));
  }
  return query.toString();
};

export const buildPathWithQuery = (
  path: string,
  params: Record<string, ListQueryValue>
): string => {
  const query = buildQueryString(params);
  return query ? `${path}?${query}` : path;
};

export const buildCursorListHref = (path: string, query: CursorListQuery): string =>
  buildPathWithQuery(path, {
    status: query.status,
    cursor: query.cursor,
    limit: query.limit
  });

export const parseListLimitParam = (raw: string | undefined): number | undefined => {
  if (!raw) {
    return undefined;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }
  return Math.min(parsed, 100);
};
