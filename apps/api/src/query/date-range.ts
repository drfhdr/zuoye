export type UsageSummaryRange = {
  from: string;
  to: string;
  days: number;
};

export type ParsedDateRange =
  | {
      ok: true;
      since?: Date;
      untilExclusive?: Date;
      range?: UsageSummaryRange;
    }
  | {
      ok: false;
      field: "since" | "until" | "range";
      detail: string;
    };

export type ValidDateRange = Extract<ParsedDateRange, { ok: true }>;
export type InvalidDateRange = Extract<ParsedDateRange, { ok: false }>;

export type DateRangeQuery = {
  since?: string;
  until?: string;
};

export const DAY_MS = 86_400_000;

export const utcDateString = (date: Date): string => date.toISOString().slice(0, 10);

export const parseUtcDateOnly = (value: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || utcDateString(date) !== value ? null : date;
};

export const addUtcDays = (date: Date, days: number): Date =>
  new Date(date.getTime() + days * DAY_MS);

export const dateOnlyEndExclusive = (dateOnly: string): Date =>
  addUtcDays(new Date(`${dateOnly}T00:00:00.000Z`), 1);

const inclusiveDays = (since: Date, until: Date): number =>
  Math.round((until.getTime() - since.getTime()) / DAY_MS) + 1;

export const parseDateRangeQuery = ({
  since: rawSince,
  until: rawUntil
}: DateRangeQuery): ParsedDateRange => {
  const since = rawSince ? parseUtcDateOnly(rawSince) : undefined;
  const until = rawUntil ? parseUtcDateOnly(rawUntil) : undefined;

  if (rawSince && !since) {
    return {
      ok: false,
      field: "since",
      detail: "since must be a YYYY-MM-DD date."
    } satisfies InvalidDateRange;
  }
  if (rawUntil && !until) {
    return {
      ok: false,
      field: "until",
      detail: "until must be a YYYY-MM-DD date."
    } satisfies InvalidDateRange;
  }
  if (since && until && since.getTime() > until.getTime()) {
    return {
      ok: false,
      field: "range",
      detail: "since must be before or equal to until."
    } satisfies InvalidDateRange;
  }

  return {
    ok: true,
    ...(since ? { since } : {}),
    ...(until ? { untilExclusive: addUtcDays(until, 1) } : {}),
    ...(since && until && rawSince && rawUntil
      ? {
          range: {
            from: rawSince,
            to: rawUntil,
            days: inclusiveDays(since, until)
          }
        }
      : {})
  } satisfies ValidDateRange;
};

export const usageSummaryRangeFromDays = (
  days: 7 | 30,
  now: Date
): UsageSummaryRange => {
  const start = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - (days - 1)
  );
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  return {
    from: utcDateString(new Date(start)),
    to: utcDateString(new Date(end)),
    days
  };
};

export const USAGE_SUMMARY_MAX_DAYS = 366;

export const validateUsageSummaryRange = (
  range: UsageSummaryRange
): InvalidDateRange | null =>
  range.days > USAGE_SUMMARY_MAX_DAYS
    ? {
        ok: false,
        field: "range",
        detail: `range must cover at most ${USAGE_SUMMARY_MAX_DAYS} days.`
      }
    : null;

export const resolveUsageSummaryRange = (
  parsedRange: ValidDateRange,
  fallbackDays: 7 | 30,
  now: Date
): UsageSummaryRange => {
  if (parsedRange.range) {
    return parsedRange.range;
  }

  if (parsedRange.since) {
    const today = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const until = parsedRange.since.getTime() > today.getTime() ? parsedRange.since : today;
    return {
      from: utcDateString(parsedRange.since),
      to: utcDateString(until),
      days: inclusiveDays(parsedRange.since, until)
    };
  }

  if (parsedRange.untilExclusive) {
    const until = addUtcDays(parsedRange.untilExclusive, -1);
    const from = addUtcDays(until, -(fallbackDays - 1));
    return {
      from: utcDateString(from),
      to: utcDateString(until),
      days: fallbackDays
    };
  }

  return usageSummaryRangeFromDays(fallbackDays, now);
};
