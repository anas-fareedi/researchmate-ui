import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, XCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

type Row = { label: string; value: string; ok?: boolean };

export default function Diagnostics() {
  const { user, session } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const append = (m: string) =>
    setLog((l) => [`[${new Date().toLocaleTimeString()}] ${m}`, ...l].slice(0, 100));

  const refresh = async () => {
    setBusy(true);
    append("Refreshing auth state…");
    const { data: u } = await supabase.auth.getUser();
    const { data: s } = await supabase.auth.getSession();
    const usr = u.user;

    const next: Row[] = [
      { label: "Signed in", value: usr ? "yes" : "no", ok: !!usr },
      { label: "User ID", value: usr?.id ?? "—" },
      { label: "Email", value: usr?.email ?? "—" },
      {
        label: "Email confirmed",
        value: usr?.email_confirmed_at ?? "not confirmed",
        ok: !!usr?.email_confirmed_at,
      },
      { label: "Provider", value: usr?.app_metadata?.provider ?? "—" },
      { label: "Created at", value: usr?.created_at ?? "—" },
      { label: "Last sign-in", value: usr?.last_sign_in_at ?? "—" },
      {
        label: "Session active",
        value: s.session ? "yes" : "no",
        ok: !!s.session,
      },
      {
        label: "Access token expires",
        value: s.session?.expires_at
          ? new Date(s.session.expires_at * 1000).toLocaleString()
          : "—",
      },
    ];
    setRows(next);
    append(`User: ${usr?.email ?? "none"} | confirmed: ${!!usr?.email_confirmed_at}`);
    setBusy(false);
  };

  useEffect(() => {
    refresh();
    const { data: sub } = supabase.auth.onAuthStateChange((evt) => {
      append(`auth event: ${evt}`);
      refresh();
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const testSession = async () => {
    append("Testing protected query (history)…");
    const { error, count } = await supabase
      .from("history")
      .select("*", { count: "exact", head: true });
    if (error) append(`❌ history query failed: ${error.message}`);
    else append(`✅ history query OK (rows: ${count ?? 0})`);
  };

  return (
    <div className="min-h-screen grid-bg px-4 py-10">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={testSession}>
              Test DB access
            </Button>
            <Button size="sm" onClick={refresh} disabled={busy}>
              <RefreshCw className={`w-4 h-4 mr-2 ${busy ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        <h1 className="text-2xl font-semibold tracking-tight mb-1">Auth Diagnostics</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Current session details, email confirmation status, and live auth events.
        </p>

        <div className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
          {rows.map((r) => (
            <div key={r.label} className="grid grid-cols-[180px_1fr_auto] gap-3 items-center px-4 py-3 text-sm">
              <span className="text-muted-foreground">{r.label}</span>
              <span className="font-mono break-all">{r.value}</span>
              {typeof r.ok === "boolean" ? (
                r.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <XCircle className="w-4 h-4 text-destructive" />
                )
              ) : (
                <span />
              )}
            </div>
          ))}
        </div>

        {!user?.email_confirmed_at && user && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-sm p-4">
            Your email isn't confirmed. Sign out and sign up again — new accounts auto-confirm.
          </div>
        )}

        <h2 className="mt-8 mb-2 text-sm font-medium">Event log</h2>
        <div className="rounded-xl border border-border bg-card/60 p-3 font-mono text-xs h-64 overflow-auto">
          {log.length === 0 ? (
            <div className="text-muted-foreground">No events yet.</div>
          ) : (
            log.map((l, i) => <div key={i}>{l}</div>)
          )}
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          Session JSON length: {session ? JSON.stringify(session).length : 0} chars
        </p>
      </div>
    </div>
  );
}
