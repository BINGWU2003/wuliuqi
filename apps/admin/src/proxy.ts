import { DEFAULT_GAME_KEY } from "@wuliuqi/types";
import { ADMIN_SESSION_COOKIE } from "@wuliuqi/auth/constants";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/auth/sign-in", "/login"];

function mapLegacyPath(
  pathname: string,
  searchParams: URLSearchParams,
): URL | null {
  if (pathname === "/login") {
    const next = new URL("http://localhost/auth/sign-in");
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    return next;
  }

  if (pathname === "/accounts/new" || pathname === "/accounts/codm/new") {
    const next = new URL("http://localhost/dashboard/accounts");
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    next.searchParams.set("create", "1");
    return next;
  }

  const accountEditMatch = pathname.match(
    /^\/accounts\/(?:codm\/)?(\d+)\/edit$/,
  );
  if (accountEditMatch?.[1]) {
    const next = new URL("http://localhost/dashboard/accounts");
    searchParams.forEach((v, k) => {
      if (k !== "mode") next.searchParams.append(k, v);
    });
    const mode = searchParams.get("mode");
    next.searchParams.set(
      mode === "view" ? "view" : "edit",
      accountEditMatch[1],
    );
    return next;
  }

  if (pathname === "/accounts/recycle") {
    const next = new URL("http://localhost/dashboard/accounts/recycle");
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    return next;
  }

  if (pathname === "/accounts") {
    const next = new URL("http://localhost/dashboard/accounts");
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    return next;
  }

  if (pathname === "/emails/new") {
    const next = new URL("http://localhost/dashboard/emails");
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    next.searchParams.set("create", "1");
    return next;
  }

  const emailEditMatch = pathname.match(/^\/emails\/(\d+)\/edit$/);
  if (emailEditMatch?.[1]) {
    const next = new URL("http://localhost/dashboard/emails");
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    next.searchParams.set("edit", emailEditMatch[1]);
    return next;
  }

  if (pathname === "/emails/postfixes") {
    const next = new URL("http://localhost/dashboard/emails/postfixes");
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    return next;
  }

  if (pathname === "/emails") {
    const next = new URL("http://localhost/dashboard/emails");
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    return next;
  }

  if (
    pathname === "/xianyu" ||
    pathname === "/xianyu/sync" ||
    pathname === "/xianyu/operations" ||
    pathname === "/platform" ||
    pathname === "/attribute-definitions" ||
    pathname.startsWith("/carousels/")
  ) {
    const next = new URL(`http://localhost/dashboard${pathname}`);
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    return next;
  }

  if (pathname === "/statistics" || pathname === "/system") {
    const next = new URL("http://localhost/dashboard/overview");
    searchParams.forEach((v, k) => next.searchParams.append(k, v));
    return next;
  }

  return null;
}

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (searchParams.getAll("game_key").some((key) => key !== DEFAULT_GAME_KEY)) {
    return new NextResponse(null, { status: 404 });
  }

  if (pathname.startsWith("/api")) {
    return NextResponse.next();
  }

  const hasSession = Boolean(request.cookies.get(ADMIN_SESSION_COOKIE)?.value);

  const legacyTarget = mapLegacyPath(pathname, searchParams);
  if (legacyTarget) {
    const targetPathWithQuery = legacyTarget.pathname + legacyTarget.search;
    if (legacyTarget.pathname === "/auth/sign-in") {
      if (hasSession) {
        return NextResponse.redirect(
          new URL("/dashboard/accounts", request.url),
        );
      }
      return NextResponse.redirect(new URL(targetPathWithQuery, request.url));
    }

    if (!hasSession) {
      const signInUrl = new URL("/auth/sign-in", request.url);
      signInUrl.searchParams.set("redirect", targetPathWithQuery);
      return NextResponse.redirect(signInUrl);
    }

    return NextResponse.redirect(new URL(targetPathWithQuery, request.url));
  }

  const isPublic = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  if (!isPublic && !hasSession) {
    const signInUrl = new URL("/auth/sign-in", request.url);
    signInUrl.searchParams.set("redirect", pathname + request.nextUrl.search);
    return NextResponse.redirect(signInUrl);
  }

  if (isPublic && hasSession) {
    return NextResponse.redirect(new URL("/dashboard/accounts", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
