# A job

One posting.

## Sub-features

- The title, the company, and the description.
- Apply, save, and the link to the original posting.
- Back returns to Today, Search, or Library when the URL has `from`.

## How to get to it

Open a row on Jobs, Search, or Today. The URL is `/jobs/<id>`.

## Driving it with Playwright

Needs the API and a job id that exists in the local database.

```js
await page.goto("http://127.0.0.1:3000/jobs/" + jobId);
await page.getByRole("heading", { level: 1 }).waitFor();
```

## Gotchas

- An unknown id is a not-found page, not an empty detail.
- `from` and `outreach` are the only search params the route keeps.
