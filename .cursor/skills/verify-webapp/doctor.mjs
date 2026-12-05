const base = process.env.PINKSLIP_WEB ?? "http://127.0.0.1:3000";

async function page(path, needle) {
  const response = await fetch(base + path);
  const body = await response.text();
  if (response.status !== 200 || !body.includes(needle)) {
    console.error(`${path} status ${response.status}, missing ${JSON.stringify(needle)}`);
    process.exit(1);
  }
  console.log(`${path} 200, found ${JSON.stringify(needle)}`);
}

await page("/", "Everything for your next job.");
await page("/privacy", "Privacy policy");
