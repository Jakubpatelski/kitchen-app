// Runs on Vercel. Gives a calendar file for one kitchen week: /api/calendar?week=2027-01-04
// Phones open a real address in their calendar, but often ignore files made inside the app.
const DAY = 24 * 60 * 60 * 1000
const compact = (d: Date) => d.toISOString().slice(0, 10).replaceAll('-', '')

export function GET(request: Request): Response {
  const week = new URL(request.url).searchParams.get('week') ?? ''
  const monday = new Date(`${week}T00:00:00Z`)
  const valid = /^20\d\d-\d\d-\d\d$/.test(week) && !Number.isNaN(monday.getTime()) && monday.toISOString().startsWith(week) && monday.getUTCDay() === 1
  if (!valid) return new Response('Not a kitchen week', { status: 400 })

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kitchen app//EN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:kitchen-week-${week}`, // Adding it twice updates the same event
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${compact(monday)}`,
    `DTEND;VALUE=DATE:${compact(new Date(monday.getTime() + 7 * DAY))}`, // Not included
    'SUMMARY:Kitchen week',
    'DESCRIPTION:Clean the kitchen\\, then mark it as done in the app.',
    'TRANSP:TRANSPARENT', // Doesn't show you as busy
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Your kitchen week starts tomorrow',
    'TRIGGER:-PT6H', // Sunday at 18:00
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return new Response(lines.join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="kitchen-week-${week}.ics"`,
    },
  })
}
