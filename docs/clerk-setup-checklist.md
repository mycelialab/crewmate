# Clerk Setup Checklist

## Goal

Configure this Crew deployment for invite-only access now, while keeping the app ready to switch to public sign-up later with a simple config change.

## 1. Create And Configure The Clerk Application

- Create a Clerk application for this Crew deployment.
- Enable the login methods you want to support for testers:
  - email + password, or
  - email magic link, or
  - OAuth providers
- Copy these values into the server environment:
  - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
  - `CLERK_SECRET_KEY`

## 2. Configure Invite-Only Access In Clerk

- In Clerk, disable public self-sign-up.
- Use Clerk invitations to invite each tester by email.
- Make sure the invited email address is the same one you place in `CREWMATE_INVITED_EMAILS`.

## 3. Configure Crew Environment Variables

Set these in `.env.local` or your deployment environment:

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=...
CLERK_SECRET_KEY=...
CLERK_WEBHOOK_SIGNING_SECRET=...
DATABASE_URL=...
CREWMATE_PUBLIC_SIGNUP_ENABLED=false
CREWMATE_INVITED_EMAILS=alice@example.com,bob@example.com
CREWMATE_ADMIN_EMAILS=founder@example.com
CREWMATE_INVITE_REDIRECT_URL=https://your-app.example.com/access
```

Notes:

- `CREWMATE_PUBLIC_SIGNUP_ENABLED=false` keeps the app in invite-only mode.
- `CREWMATE_INVITED_EMAILS` is the application-side allowlist.
- `CREWMATE_ADMIN_EMAILS` controls who can access the in-app invite admin page.
- `CREWMATE_INVITE_REDIRECT_URL` is optional but recommended so Clerk invitation links land inside your app.
- `CLERK_WEBHOOK_SIGNING_SECRET` verifies Clerk webhook delivery to Crew.
- An invited user must satisfy both:
  - invited in Clerk
  - present in `CREWMATE_INVITED_EMAILS`

The app now has an admin page at `/admin/invites` that:

- writes to the database-backed allowlist
- sends a Clerk invitation automatically when Clerk is configured
- shows env fallback admins and env fallback invite entries
- tracks accepted invites and last authentication timestamps from Clerk webhooks

## 4. Configure Clerk Redirect URLs

In Clerk, configure the allowed URLs for your environment:

- local dev origin
- preview origin, if any
- production origin

Recommended app routes to verify:

- `/`
- `/access`
- `/bots`
- `/activity`
- `/api/webhooks/clerk`

## 4A. Configure Clerk Webhooks

- In Clerk, create a webhook endpoint pointing to:
  - `https://your-app.example.com/api/webhooks/clerk`
- Subscribe at minimum to:
  - `user.created`
  - `user.updated`
  - `session.created`
- Copy the webhook signing secret into:
  - `CLERK_WEBHOOK_SIGNING_SECRET`

Why this matters:

- Crew uses these events to mark invites as accepted
- Crew records the accepted user and latest authentication time locally

## 5. Verify Invite-Only Flow

Test these cases:

1. Signed out visitor:
   - sees the app shell
   - sees `Sign In`
   - does not see public `Sign Up`
2. Invited user:
   - can sign in
   - can enter workspace pages
   - sees only their own data
3. Signed-in but non-allowlisted user:
   - is redirected to `/access`
   - cannot use workspace pages or APIs

## 6. When You Want To Open Public Registration Later

You do not need to change the app code. Do these instead:

1. In Clerk:
   - enable public self-sign-up
2. In Crew environment:
   - set `CREWMATE_PUBLIC_SIGNUP_ENABLED=true`
3. Optionally:
   - clear `CREWMATE_INVITED_EMAILS`, or keep it for admin reference only

After that:

- the app will show `Sign Up`
- signed-in users will be treated as allowed without the invite allowlist

## 7. Recommended Operational Practice

- Keep `CREWMATE_INVITED_EMAILS` in deployment secrets, not in committed files.
- Treat Clerk invitations as the user-facing invite mechanism.
- Treat `CREWMATE_INVITED_EMAILS` as the app-side enforcement layer.
