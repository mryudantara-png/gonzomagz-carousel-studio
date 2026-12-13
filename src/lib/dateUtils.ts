const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const DAY_NAMES_ID = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

const DAY_SHORT_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export interface WeekDay {
  isoDate: string;
  dayName: string;
  dayShort: string;
  dayNumber: number;
  monthShort: string;
  year: number;
  isToday: boolean;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function parseLocalISODate(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    return new Date(NaN);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(year, month, day);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function getMondayOfWeek(referenceDate: Date = new Date()): Date {
  const dayOfWeek = referenceDate.getDay(); // 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + diffToMonday
  );
}

export function getWeekDays(referenceDate: Date = new Date()): WeekDay[] {
  const monday = getMondayOfWeek(referenceDate);
  const todayIso = toLocalISODate(new Date());

  return Array.from({ length: 7 }, (_, index) => {
    const current = addDays(monday, index);
    const isoDate = toLocalISODate(current);
    return {
      isoDate,
      dayName: DAY_NAMES_ID[index],
      dayShort: DAY_SHORT_ID[index],
      dayNumber: current.getDate(),
      monthShort: MONTH_SHORT_ID[current.getMonth()],
      year: current.getFullYear(),
      isToday: isoDate === todayIso,
    };
  });
}

export function formatShortDateId(iso: string): string {
  const parsed = parseLocalISODate(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return `${parsed.getDate()} ${MONTH_SHORT_ID[parsed.getMonth()]}`;
}

export function formatWeekRangeId(days: WeekDay[]): string {
  if (days.length === 0) return '';
  const first = days[0];
  const last = days[days.length - 1];

  if (first.year === last.year && first.monthShort === last.monthShort) {
    return `${first.dayNumber}–${last.dayNumber} ${last.monthShort} ${last.year}`;
  }

  if (first.year === last.year) {
    return `${first.dayNumber} ${first.monthShort}–${last.dayNumber} ${last.monthShort} ${last.year}`;
  }

  return `${first.dayNumber} ${first.monthShort} ${first.year}–${last.dayNumber} ${last.monthShort} ${last.year}`;
}
