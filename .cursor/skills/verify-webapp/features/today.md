# Today

What a signed-in person should do next.

## Sub-features

- The day's list, rendered by the shared split layout.
- A signed-in visitor on a wide window is sent here from `/` when the count is above zero.

## How to get to it

The desktop rail, or `/today`. The phone tab bar does not have Today. The home page only navigates here at `min-width: 900px`.

## Driving it with Playwright

Needs a signed-in session from the API. A guest who opens `/today` is not the signed-in list.

```js
await page.setViewportSize({ width: 1280, height: 900 });
await page.goto("http://127.0.0.1:3000/today");
```

## Gotchas

- The route sets `ssr: false`. A curl of `/today` is not the list.
- The count comes from the API. A failed count sends a signed-in person to Jobs instead.
