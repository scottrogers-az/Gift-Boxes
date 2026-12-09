import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { authMiddleware } from "next-firebase-auth-edge/lib/next/middleware";
import { SELLER_ONLY_PUBLIC_PATHS } from "@/config/seller-paths";
import {
  authCookieOptions,
  isAuthCookieConfigured,
} from "@/lib/auth/cookie-config";

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/signup",
  "/terms",
  "/privacy",
  "/products",
  "/collections",
  "/pages",
  "/policies",
  "/cart",
  "/orders",
  "/discount",
  "/search",
  "/password",
  "/robots.txt",
  "/sitemap.xml",
  "/api/signup",
  "/api/send-welcome-email",
  "/api/send-sms-promo",
  "/api/webhooks/stripe",
  "/api/webhooks/paypal",
  "/api/webhooks/suppliers",
  "/api/webhooks/resend",
  "/api/suppliers/sync",
  "/api/jobs",
  "/api/email",
  "/api/ai-images",
  "/unsubscribe",
  "/subscribe",
  ...SELLER_ONLY_PUBLIC_PATHS,
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

function redirectToLogin(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (isPublicPath(pathname)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("redirect", pathname);
  return NextResponse.redirect(url);
}

export default function middleware(request: NextRequest) {
  // A fresh clone must boot and render the storefront before secrets are wired up.
  if (!isAuthCookieConfigured()) {
    return NextResponse.next();
  }

  return authMiddleware(request, {
    ...authCookieOptions(),
    loginPath: "/api/login",
    logoutPath: "/api/logout",
    handleValidToken: async (_tokens, headers) =>
      NextResponse.next({ request: { headers } }),
    handleInvalidToken: async () => redirectToLogin(request),
    handleError: async () => redirectToLogin(request),
  });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    "/api/login",
    "/api/logout",
  ],
};
