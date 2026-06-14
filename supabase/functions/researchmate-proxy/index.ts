import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const BACKEND_ORIGIN = "https://researchmate-1yzg.onrender.com";
const FUNCTION_NAME = "researchmate-proxy";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const incomingUrl = new URL(req.url);
    const marker = `/${FUNCTION_NAME}`;
    const markerIndex = incomingUrl.pathname.indexOf(marker);
    const proxyPath = markerIndex >= 0
      ? incomingUrl.pathname.slice(markerIndex + marker.length) || "/"
      : incomingUrl.pathname;
    const targetUrl = new URL(`${BACKEND_ORIGIN}${proxyPath}`);
    targetUrl.search = incomingUrl.search;

    const headers = new Headers();
    const contentType = req.headers.get("content-type");
    const accept = req.headers.get("accept");
    if (contentType) headers.set("content-type", contentType);
    if (accept) headers.set("accept", accept);
    headers.set("x-researchmate-proxy", FUNCTION_NAME);

    const backendRes = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
      redirect: "follow",
    });

    const responseHeaders = new Headers(corsHeaders);
    const backendContentType = backendRes.headers.get("content-type");
    if (backendContentType) responseHeaders.set("content-type", backendContentType);
    responseHeaders.set("cache-control", "no-store");

    return new Response(backendRes.body, {
      status: backendRes.status,
      statusText: backendRes.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Proxy request failed" }, 502);
  }
});