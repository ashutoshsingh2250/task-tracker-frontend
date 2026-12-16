import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE_NAMES = ['__Host-tt_session', 'tt_session'];
const PUBLIC_TENANT_ROUTES = ['/login', '/login/reset', '/login/mfa'];
const OFFLINE_FALLBACK_PATH = '/offline-today';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === '/operator') {
    if (request.headers.get('host') !== '127.0.0.1:3000') return new NextResponse(null, { status: 404 });
    const response = NextResponse.next();
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Content-Security-Policy', "frame-ancestors 'none'");
    return response;
  }
  if (pathname === OFFLINE_FALLBACK_PATH) return NextResponse.next();
  const tenantMatch = pathname.match(/^\/t\/([^/]+)(\/.*)?$/);
  const tenantSlug = tenantMatch?.[1];
  const tenantPath = tenantMatch?.[2] || '/';
  const isTenantRoute = Boolean(tenantSlug);
  const isPublicTenantRoute = isTenantRoute && PUBLIC_TENANT_ROUTES.some((route) => tenantPath === route || tenantPath.startsWith(`${route}/`));
  const hasSessionCookie = SESSION_COOKIE_NAMES.some((name) => request.cookies.has(name));

  if (!hasSessionCookie && !isPublicTenantRoute) {
    const loginUrl = new URL(isTenantRoute ? `/t/${encodeURIComponent(tenantSlug!)}/login` : '/t/default/login', request.url);
    loginUrl.searchParams.set('returnTo', `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|sw.js|serwist(?:/|$)|manifest.webmanifest|icons/).*)'],
};
