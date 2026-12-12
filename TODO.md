# To-do

What's done and what's next for the kitchen app. Change `[ ]` to `[x]` when something is finished.

## Done

- [x] Main pages: schedule, cleaning guide, payments, kitchen, admin
- [x] Demo mode that works without a database
- [x] README with screenshots
- [x] Layout that works on phones, laptops and big monitors
- [x] Private settings kept out of GitHub
- [x] Supabase project created and connected
- [x] Database tables and security rules set up
- [x] Permission rules tested (admin, member, outsider, logged out)
- [x] Login links set up for local use
- [x] First account created and joined as admin
- [x] Discord reminders: automatic on Monday and Sunday, and on click

## Now: test with the real database

- [ ] Fill in the Admin page: MobilePay number, usual amount, kitchen code
- [ ] Check that the room names match the real rooms
- [ ] Take a week and mark it as done
- [ ] Upload a photo to the cleaning guide
- [ ] Join with a second account, report a payment and confirm it as admin

## Next: put it online

- [ ] Import the repo on Vercel
- [ ] Add the environment variables listed in `.env.example`
- [ ] Deploy
- [ ] Add the new address to Supabase (Site URL and Redirect URLs)
- [ ] Decide on emails: set up an email service or turn off email confirmation
- [ ] Test sign-up and login on a phone
- [ ] Invite 2-3 flatmates to try it
- [ ] Invite everyone

## Later: improvements

- [ ] Delete photos from storage when their guide section is deleted
- [ ] Clean up the code checker warnings (Payments, Admin, Schedule)
- [ ] Add the missing screens to the design: payments, cleaning guide, phone layouts
- [ ] Improve the Discord reminders (wording, times, link to the app)
- [ ] Collect feedback from flatmates and pick the next features
