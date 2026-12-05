# Account

Who is signed in.

## Sub-features

- Email: send a code, then enter the 6-digit code.
- Sign in with Apple, when Apple is configured.
- Signed-out copy is the heading "Browsing as a guest".

## How to get to it

Landing, "Sign in". The URL is `/you/account`.

## Driving it with Playwright

The page renders without the API. Sending a code does not.

```js
await page.goto("http://127.0.0.1:3000/you/account");
await page.getByRole("heading", { name: "Browsing as a guest" }).waitFor();
```

## Gotchas

- On a local API the code is filled in and no email is sent. Against production, the code arrives by email.
- Apple needs the Apple client id in `.dev.vars`. Without it the Apple button is absent and email remains.
