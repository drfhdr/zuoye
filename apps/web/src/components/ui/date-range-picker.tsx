"use client";

import { startOfMonth, startOfYear, subDays } from "date-fns";
import { zhCN } from "date-fns/locale/zh-CN";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { DayPicker, type DateRange } from "react-day-picker";

import {
  buildDateRangeHref,
  dateRangeValueToLocalRange,
  labelForDateRange,
  localRangeToDateRangeValue,
  type DateRangeValue
} from "@/src/lib/date-range";

import { Button } from "./button";
import styles from "./date-range-picker.module.css";

type DateRangePickerProps = {
  value: DateRangeValue;
  removeParamsOnApply?: string[];
};

type Preset = {
  label: string;
  range: DateRange;
};

export const DateRangePicker = ({
  value,
  removeParamsOnApply = []
}: DateRangePickerProps) => {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rootRef = useRef<HTMLDetailsElement>(null);
  const [draft, setDraft] = useState<DateRange | undefined>(() =>
    dateRangeValueToLocalRange(value)
  );

  useEffect(() => {
    setDraft(dateRangeValueToLocalRange(value));
  }, [value.since, value.until]);

  const presets = useMemo<Preset[]>(() => {
    const today = new Date();
    return [
      { label: "今天", range: { from: today, to: today } },
      { label: "近 7 天", range: { from: subDays(today, 6), to: today } },
      { label: "近 30 天", range: { from: subDays(today, 29), to: today } },
      { label: "本月", range: { from: startOfMonth(today), to: today } },
      { label: "今年", range: { from: startOfYear(today), to: today } }
    ];
  }, []);

  const hrefForRange = (nextRange: DateRangeValue): string => {
    return buildDateRangeHref({
      pathname,
      searchParams,
      range: nextRange,
      removeParams: removeParamsOnApply
    });
  };

  const pushRange = (nextRange: DateRangeValue) => {
    router.push(hrefForRange(nextRange));
    rootRef.current?.removeAttribute("open");
  };

  return (
    <details className={styles.root} ref={rootRef}>
      <summary className={styles.trigger} aria-haspopup="dialog">
        {labelForDateRange(value)}
      </summary>
      <div className={styles.popover} role="dialog" aria-label="选择日期范围">
        <div className={styles.presets}>
          {presets.map((preset) => (
            <a
              key={preset.label}
              className={styles.preset}
              href={hrefForRange(localRangeToDateRangeValue(preset.range))}
              onClick={() => rootRef.current?.removeAttribute("open")}
            >
              {preset.label}
            </a>
          ))}
        </div>
        <div className={styles.calendarWrap}>
          <DayPicker
            mode="range"
            selected={draft}
            onSelect={setDraft}
            numberOfMonths={2}
            locale={zhCN}
            weekStartsOn={1}
            defaultMonth={draft?.from ?? draft?.to ?? new Date()}
            classNames={{
              root: styles.calendar,
              months: styles.months,
              month: styles.month,
              month_caption: styles.monthCaption,
              caption_label: styles.captionLabel,
              nav: styles.nav,
              button_previous: styles.navButton,
              button_next: styles.navButton,
              chevron: styles.chevron,
              month_grid: styles.monthGrid,
              weekdays: styles.weekdays,
              weekday: styles.weekday,
              week: styles.week,
              day: styles.day,
              day_button: styles.dayButton,
              outside: styles.outside,
              today: styles.today,
              selected: styles.selected,
              range_start: styles.rangeStart,
              range_end: styles.rangeEnd,
              range_middle: styles.rangeMiddle
            }}
          />
          <div className={styles.actions}>
            <a className={styles.clearLink} href={hrefForRange({})}>
              清除
            </a>
            <Button
              type="button"
              variant="primary"
              onClick={() => pushRange(localRangeToDateRangeValue(draft))}
            >
              应用
            </Button>
          </div>
        </div>
      </div>
    </details>
  );
};
