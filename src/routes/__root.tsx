import { ownerDashboardAvailable } from "@/features/owner-dashboard/access";
import { Outlet, createRootRoute, HeadContent, Scripts, useMatch } from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { WhatsAppFab } from "@/components/WhatsAppFab";
import { ThandiChat } from "@/components/ThandiChat";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-7xl text-gold">404</h1>
        <h2 className="mt-4 text-xl font-light text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <a href="/" className="btn-primary mt-6 inline-block">
          Go Home
        </a>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Cosy Corner Guest House | eMalahleni" },
      {
        name: "description",
        content:
          "Comfortable guest house in Hlalanikahle, eMalahleni, with five rooms, a swimming pool and welcoming South African hospitality.",
      },
      { name: "author", content: "Cosy Corner Guest House" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,300;1,400&family=Montserrat:wght@200;300;400;500&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const admin = useMatch({ from: "/admin", shouldThrow: false });
  if (ownerDashboardAvailable && admin) return <Outlet />;

  return (
    <>
      <Header />
      <main className="pt-[60px]">
        <Outlet />
      </main>
      <Footer />
      <WhatsAppFab />
      <ThandiChat />
    </>
  );
}
