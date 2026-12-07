# Browser tests

About 22 test sets that open the real built website in a headless browser and click through it like a student or the admin would.

They never touch the real database: `e2e/cloud.py` is an in-memory fake Supabase (logins, tables, RPCs, file storage), and every test routes the website's Supabase calls to it.

## Run

```bash
pip install playwright --break-system-packages && python3 -m playwright install chromium   # once
bash tests/e2e/run_all.sh            # build + all suites (about 15 minutes)
bash tests/e2e/run_all.sh fees bills # only some
```

Each line prints `ok` or `FAIL` with the failed checks. Screenshots go to `tests/e2e/shots/` (not saved in git).

## What each set covers

| Set | Covers |
|---|---|
| cloud | login, saving progress online, admin student list |
| safe | backup, restore, PIN vault, reset, storage meter |
| site | public website, institute info, photos, login pages |
| keep | "keep me signed in" rules, logout on browser close |
| sess | one login at a time, online now, login history |
| fees, bills | fee payments, receipts, fee list, student's "My fees" |
| adm | enquiries, admission form with photo, login slip |
| big | large data, paging |
| full, new | full student journey, new student flow |
| ctsp, ctsp_admin | CTSP exam mode and its admin settings |
| mist, ind | Hindi mistake checking, result counts |
| guide, scroll, alt, fit, wide | How-to-start page, auto-scroll, alt-code hints, layouts |
| today | admin Today page and student search |

**Rule:** run the sets that touch what you change before every push, and all of them before a big change.
