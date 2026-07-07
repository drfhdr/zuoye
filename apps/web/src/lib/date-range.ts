export type DateRangeValue = {
  since?: string;
  until?: string;
};

export type LocalDateRange = {
  from: Date | undefined;
  to?: Date;
};

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const isDateOnlyString = (value: string | undefined): value is string => {
  if (!value || !DATE_ONLY_PATTERN.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const dateOnlyToLocalDate = (value: string | undefined): Date | undefined => {
  if (!isDateOnlyString(value)) {
    return undefined;
  }
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

export const localDateToDateOnly = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const dateRangeValueToLocalRange = (
  value: DateRangeValue
): LocalDateRange | undefined => {
  const from = dateOnlyToLocalDate(value.since);
  const to = dateOnlyToLocalDate(value.until);
  return from || to ? { from, to } : undefined;
};

export const localRangeToDateRangeValue = (
  range: LocalDateRange | undefined
): DateRangeValue => ({
  ...(range?.from ? { since: localDateToDateOnly(range.from) } : {}),
  ...(range?.to ? { until: localDateToDateOnly(range.to) } : {})
});

export const labelForDateRange = (value: DateRangeValue): string => {
  if (value.since && value.until) {
    return `${value.since} 至 ${value.until}`;
  }
  if (value.since) {
    return `${value.since} 之后`;
  }
  if (value.until) {
    return `${value.until} 之前`;
  }
  return "全部时间";
};

export const parseDateRangeSearchParams = (searchParams: {
  since?: string;
  until?: string;
}): DateRangeValue => {
  const range: DateRangeValue = {};
  if (isDateOnlyString(searchParams.since)) {
    range.since = searchParams.since;
  }
  if (isDateOnlyString(searchParams.until)) {
    range.until = searchParams.until;
  }

  if (range.since && range.until && range.since > range.until) {
    return {};
  }
  return range;
};

export const appendDateRangeParams = (
  params: URLSearchParams,
  range?: DateRangeValue
) => {
  if (isDateOnlyString(range?.since)) {
    params.set("since", range.since);
  }
  if (isDateOnlyString(range?.until)) {
    params.set("until", range.until);
  }
};

export const buildInternalQuery = (
  values: Record<string, string | number | undefined>,
  range?: DateRangeValue
) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }
  appendDateRangeParams(params, range);
  return params.toString();
};

export const buildDateRangeHref = ({
  pathname,
  searchParams,
  range,
  removeParams = []
}: {
  pathname: string;
  searchParams: URLSearchParams;
  range: DateRangeValue;
  removeParams?: string[];
}): string => {
  const next = new URLSearchParams(searchParams.toString());
  removeParams.forEach((key) => next.delete(key));

  if (isDateOnlyString(range.since)) {
    next.set("since", range.since);
  } else {
    next.delete("since");
  }
  if (isDateOnlyString(range.until)) {
    next.set("until", range.until);
  } else {
    next.delete("until");
  }

  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
};
