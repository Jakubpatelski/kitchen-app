import { addDays, format } from 'date-fns'
import type { Week } from './weeks'

/** Android opens Google Calendar. iPhones and computers get a calendar file from api/calendar.ts. */
export function calendarLink(week: Week): string {
  if (!/Android/i.test(navigator.userAgent)) return `/api/calendar?week=${week.key}`
  const day = (d: Date) => format(d, 'yyyyMMdd')
  const event = new URLSearchParams({
    action: 'TEMPLATE',
    text: 'Kitchen week',
    dates: `${day(week.monday)}/${day(addDays(week.monday, 7))}`, // The end day isn't included
    details: 'Clean the kitchen, then mark it as done in the app.',
  })
  return `https://calendar.google.com/calendar/render?${event}`
}
