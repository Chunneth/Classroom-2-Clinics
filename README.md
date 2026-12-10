# Clinic Sign Up Sheet – Classrooms 2 and 4

Deploy from GitHub to Netlify (drag-and-drop deploys don't install the function's dependency).

- First screen: parents choose Classroom 2 or Classroom 4.
  Direct links also work: /#class2 and /#class4
- Classroom 2: Jan 19–29, 2027 (Jan 18 MLK Day greyed out). Classroom 4: Feb 1–12, 2027.
- Max 2 clinics per day per classroom. Wednesdays are remote only (enforced on the page and the server).
- Shared sign-ups are stored in Netlify Blobs (store: clinic-signup-class2, one list per classroom) — no setup needed.
- Optional: add an environment variable ADMIN_KEY in Netlify, then open
  https://YOUR-SITE.netlify.app/?admin=YOUR_KEY to remove any sign-up.
  Parents can remove only their own (from the same device they signed up on).
- Open pages refresh every 5 seconds while someone is using them; after 2 minutes with no
  activity (or when the tab is hidden) they stop calling the server until tapped.
