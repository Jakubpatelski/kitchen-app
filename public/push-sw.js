// Part of the service worker (see importScripts in vite.config.ts): shows reminders.
self.addEventListener('push', (event) => {
  let message = {}
  try {
    message = event.data.json()
  } catch {
    // An empty message still has to show something
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Kitchen', {
      body: message.body || 'Open the app to see your week.',
      icon: '/icon-192.png',
      tag: 'kitchen-reminder',
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow('/'))),
  )
})
