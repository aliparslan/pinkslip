import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { sessionQueryOptions } from "@pinkslip/data";
import { SPLIT_HINT_KEY } from "../features/split/media";
import { readRequestHints, REQUEST_HINTS_KEY, SERVER_RENDERS_SIGNED_OUT } from "../platform/request-hints";
import { Shell } from "../features/shell/Shell";
import { NavigationEffects } from "../features/navigation/NavigationEffects";
import { NotFoundPage, RouteErrorPage } from "../features/states/PageStates";
import { SessionEffects } from "../features/session/SessionEffects";
import { SessionGate } from "../features/session/SessionGate";
import { ApplicationReturnPrompt } from "../features/job-detail/ApplicationReturnPrompt";
import { PushEffects } from "../features/alerts/PushEffects";
import { Commands } from "../features/commands/Commands";
import { ErrorEffects } from "../features/errors/ErrorEffects";
import { chromeColor, ThemeEffects } from "../features/theme/theme";
import { ToastProvider, TooltipProvider } from "../kit";
import { LogoShapesContext, type LogoShapes } from "../ui/CompanyLogo";
import { LOGO_SHAPES_KEY } from "../platform/logo-shapes";
import { useQueryClient } from "@tanstack/react-query";
import type { RouterContext } from "../platform/router-context";
import themeCss from "@pinkslip/tokens/tokens.css?url";
import fontsCss from "@pinkslip/tokens/fonts.css?url";
import untitledRoman from "../../../../packages/tokens/fonts/untitled-sans-vf-roman.woff2?url";
import resetCss from "../styles/reset.css?url";
import baseCss from "../styles/base.css?url";
import navigationCss from "../styles/navigation.css?url";

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      // `viewport-fit=cover` lets the page reach under the notch and home
      // indicator; the `--safe-*` tokens pad content back out of them.
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Pinkslip" },
    ],
    links: [
      // The one face nearly every page sets, fetched with the CSS rather than
      // after it, so text doesn't reflow when it arrives (italic and the
      // share images' face load on demand).
      { rel: "preload", href: untitledRoman, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      ...[themeCss, fontsCss, resetCss, baseCss, navigationCss].map((href) => ({ rel: "stylesheet", href })),
      // Tab icons are the bare mark only: browsers that also saw the 192px
      // install icon (a pink tile) sometimes picked it for the tab.
      { rel: "icon", type: "image/svg+xml", sizes: "any", href: "/favicon.svg" },
      { rel: "icon", type: "image/png", sizes: "96x96", href: "/icons/favicon-96.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/icons/apple-touch-icon-180.png" },
      { rel: "manifest", href: "/manifest.json" },
    ],
  }),
  // On the server only: the visitor's last layout and their session (signed
  // in, a guest, or none), so the first frame is drawn as they'll see it
  // rather than drawn signed out and then redrawn (owner, 2026-12-05). Both
  // reach the browser with the page (router.tsx's SSR query integration).
  beforeLoad: async ({ context }) => {
    if (typeof window !== "undefined") return;
    const hints = await readRequestHints();
    context.queryClient.setQueryData(SPLIT_HINT_KEY, hints.split);
    if (!SERVER_RENDERS_SIGNED_OUT) await context.queryClient.prefetchQuery(sessionQueryOptions(context.api));
    const sessionDrawn = context.queryClient.getQueryData(sessionQueryOptions(context.api).queryKey) !== undefined;
    context.queryClient.setQueryData(REQUEST_HINTS_KEY, { ...hints, sessionDrawn });
  },
  component: Root,
  notFoundComponent: NotFoundPage,
  errorComponent: RouteErrorPage,
});

const NO_SHAPES: LogoShapes = {};

function Root() {
  // The logo shapes the page's loaders looked up on the server, handed over
  // with the page; later pages' logos settle in the browser.
  const shapes = useQueryClient().getQueryData<LogoShapes>(LOGO_SHAPES_KEY) ?? NO_SHAPES;
  return <html lang="en" suppressHydrationWarning>
    <head>
      <script src="/theme.js" />
      <HeadContent />
      {/* One browser-chrome colour per scheme. Written here because the head
          manager keeps a single tag per name; ThemeEffects repaints both when
          a mode is chosen in Appearance. */}
      <meta name="theme-color" media="(prefers-color-scheme: dark)" content={chromeColor.dark} />
      <meta name="theme-color" media="(prefers-color-scheme: light)" content={chromeColor.light} />
      {/* Safari's own banner for the iPhone app across the top of the page
          (owner, 2026-12-05); it opens the app when it's installed. */}
      <meta name="apple-itunes-app" content="app-id=6775630865" />
    </head>
    <body>
      <LogoShapesContext.Provider value={shapes}><TooltipProvider><ToastProvider><ErrorEffects /><NavigationEffects /><ThemeEffects /><SessionEffects /><PushEffects /><Shell><SessionGate><Outlet /></SessionGate></Shell><ApplicationReturnPrompt /><Commands /></ToastProvider></TooltipProvider></LogoShapesContext.Provider>
      <Scripts />
    </body>
  </html>;
}
