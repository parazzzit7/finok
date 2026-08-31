/** Native offline bundles run on capacitor://localhost while API routes stay on HTTPS. */
export function finokApiUrl(path: string) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const origin = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/$/, "");
  return origin ? `${origin}${normalizedPath}` : normalizedPath;
}
