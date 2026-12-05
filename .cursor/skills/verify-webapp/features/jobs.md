# Jobs

The feed of open early-career roles.

## Sub-features

- The list named "Jobs".
- Filters in the URL. `?q=` redirects to `/search`.
- Saving and hiding, which create a guest session.

## How to get to it

From the landing page, "Browse jobs". Or open `/jobs`. The phone tab bar and the desktop rail both have Jobs.

## Driving it with Playwright

Start `bun run dev:api` as well as the website. Then:

```js
await page.goto("http://127.0.0.1:3000/jobs");
await page.getByRole("list", { name: "Jobs" }).waitFor();
```

An empty local database shows the empty state instead of rows. The list name is the check that the feed mounted.

## Gotchas

- The route loader calls the public jobs API during SSR. Without the API worker the page errors.
- The e2e suite stubs `/api/v2`. A drive of the real server does not.
