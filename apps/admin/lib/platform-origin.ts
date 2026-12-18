import type { NextRequest } from "next/server";

// NextURL normalizes loopback IPs to localhost, unlike the browser Origin.
export function platformOrigin(request: NextRequest) {
  const host = request.headers.get("host");
  if (
    request.nextUrl.hostname === "localhost" &&
    host &&
    /^(127\.0\.0\.1|\[::1\]|localhost)(:\d{1,5})?$/.test(host)
  )
    return request.nextUrl.protocol + "//" + host;
  return request.nextUrl.origin;
}
