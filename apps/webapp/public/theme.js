// Preserve the existing preference before the first stylesheet paints.
(() => {
  let preference = "system";
  try { preference = localStorage.getItem("pinkslip-theme") || preference; } catch {}
  const mode = preference === "light" || preference === "dark"
    ? preference
    : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  document.documentElement.dataset.mode = mode;
})();

// The landing page's intro plays once a visit (owner, 2026-12-04: motion that
// feels premium; once, so returning within the visit is instant).
(() => {
  if (location.pathname !== "/") return;
  try {
    if (sessionStorage.getItem("pinkslip-intro")) document.documentElement.dataset.introSeen = "";
    else sessionStorage.setItem("pinkslip-intro", "1");
  } catch {}
})();
