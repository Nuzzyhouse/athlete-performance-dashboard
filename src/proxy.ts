import { NextResponse } from "next/server";
import { auth } from "@/auth";

const PUBLIC_PATHS = ["/login"];

export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;
  const isPublic = PUBLIC_PATHS.some((p) => nextUrl.pathname.startsWith(p));

  if (!isLoggedIn && !isPublic) {
    const loginUrl = new URL("/login", nextUrl);
    loginUrl.searchParams.set("callbackUrl", nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isLoggedIn && isPublic) {
    return NextResponse.redirect(new URL("/", nextUrl));
  }

  if (
    isLoggedIn &&
    req.auth?.user?.mustChangePassword &&
    nextUrl.pathname !== "/change-password"
  ) {
    return NextResponse.redirect(new URL("/change-password", nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  // Images and the web app manifest skip the login check: the login page shows the
  // logo, and phones fetch the home-screen icon without a session.
  matcher: [
    "/((?!api/auth|api/cron|api/vald|_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:png|gif|svg|ico|jpg|jpeg|webp)$).*)",
  ],
};
