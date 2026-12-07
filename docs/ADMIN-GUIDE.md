# Running the institute on the website

Karan Typing & Computer Institute: a short guide for the admin.

## Every day (5 minutes)

1. **Open Admin → Today.** It shows the people to call back, fees due, who is practising now, the latest payments and this month's collection.
2. **Call back enquiries.** Use the Call or WhatsApp buttons under *Call back today*. When someone joins, press **Admit** so the form fills itself.
3. **New student.** Go to **New admission**, take a photo (or pick one from the gallery), choose the course and the fee fills in by itself. Press **Create login**. Then print or share the **login slip** and the **admission form**, and get it signed.
4. **Fees.** Go to **Fees & bills → Record payment**. Choose the mode (cash or UPI). The receipt number is given automatically. Print the receipt, or tap **Picture** / **Send** to give it on WhatsApp.
5. **Finding a student.** Type a name, username or phone number in the search box at the top and press Enter.

## Every week

- **Backup.** Go to **Backup → Download backup** and keep the file on your PC and in Google Drive. A yellow bar reminds you if 7 days pass without one.
- **Fees due.** On Today, use **Fees due** and send WhatsApp reminders.
- **Errors.** Look at **Error reports** (Safety group). If anything is listed, send a screenshot to Claude.
- **Online & logins.** Check for anyone sharing their login, for example two devices in a row or "Other device" often.

## Every month

- **Progress reports.** Open each student; at the bottom choose the month in **Monthly report for parents** and press **Send** (WhatsApp) or **Print**.
- **Fees list.** In **Fees & bills**, choose the month to see who paid and the total.
- **Storage.** In **Backup**, check the storage meter. The free plan has 500 MB of data and 1 GB of photos.
- **Passages and notice.** Add new class passages and update the top notice if a new batch is starting.

## When a student leaves

- Open the student and press **Deactivate**. Their login stops, but their history and fees stay.
- If the student or a parent asks for their data to be removed, press **Delete all data**. This removes the login, results, admission form, photo and fee records. Download a backup first if you need the fee records for your accounts.

## Security

- The admin password is long and used only here. The **PIN** protects backups and the reset page.
- Turn on **Two-step login** (Admin → Two-step login). After your password you type a 6-digit code from Google Authenticator on your phone. Lost the phone? Ask Claude to switch it off from the database.
- Students are logged out when the browser closes, and only one device can be logged in at a time. You can allow "stay signed in" per student or for the whole class.
- Never share the Supabase or Vercel login. Use the **Reset** page only with a fresh backup in hand.

## If something goes wrong

| Problem | What to do |
|---|---|
| A student can't log in | Students → open the student → **New password**, then print a new slip. |
| A student says "logged out by itself" | They logged in on another device. Check **Online & logins**. |
| A page is blank or broken | Refresh the page. If it still happens, see **Error reports** and send a screenshot to Claude. |
| Hindi shows boxes | That PC needs the Kruti Dev font installed. |
| A student wants Hindi menus | Settings → **Menu language → हिंदी**, or the switch at the bottom of the menu. |
| Data deleted by mistake | Backup → **Restore** from your latest backup file. |

## For a future Claude session

The code is at github.com/Karank909/typing-by-karan. Pushing to `main` deploys to Vercel. Run `bash tests/e2e/run_all.sh` before changing anything; see `tests/README.md`.
