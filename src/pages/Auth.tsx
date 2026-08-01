import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import logoUrl from "@/assets/researchmate-logo.png";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

const emailSchema = z.string().trim().email({ message: "Invalid email" }).max(255);
const passwordSchema = z
  .string()
  .min(8, { message: "Password must be at least 8 characters" })
  .max(72, { message: "Password too long" });
const nameSchema = z.string().trim().min(1, { message: "Name required" }).max(80);

export default function Auth() {
  const nav = useNavigate();
  const { user, loading } = useAuth();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) nav("/", { replace: true });
  }, [user, loading, nav]);

  const handleSignIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const emailP = emailSchema.safeParse(fd.get("email"));
    const passP = passwordSchema.safeParse(fd.get("password"));
    if (!emailP.success) return toast.error(emailP.error.issues[0].message);
    if (!passP.success) return toast.error(passP.error.issues[0].message);

    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: emailP.data,
      password: passP.data,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    nav("/", { replace: true });
  };

  const handleSignUp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const nameP = nameSchema.safeParse(fd.get("name"));
    const emailP = emailSchema.safeParse(fd.get("email"));
    const passP = passwordSchema.safeParse(fd.get("password"));
    if (!nameP.success) return toast.error(nameP.error.issues[0].message);
    if (!emailP.success) return toast.error(emailP.error.issues[0].message);
    if (!passP.success) return toast.error(passP.error.issues[0].message);

    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email: emailP.data,
      password: passP.data,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: { display_name: nameP.data },
      },
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Account created. You're signed in.");
    nav("/", { replace: true });
  };

  return (
    <div className="min-h-screen grid-bg grid place-items-center px-4 relative overflow-hidden">
      <div aria-hidden className="absolute inset-0 pointer-events-none">
        <div
          className="aurora animate-drift w-[34rem] h-[34rem] -top-32 -left-24"
          style={{ background: "hsl(var(--primary) / 0.3)" }}
        />
        <div
          className="aurora animate-drift w-[28rem] h-[28rem] -bottom-24 -right-16"
          style={{ background: "hsl(var(--primary-glow) / 0.26)", animationDelay: "-8s" }}
        />
      </div>

      <div className="w-full max-w-md relative animate-fade-up">
        <Link to="/" className="flex items-center justify-center gap-2.5 mb-3">
          <span className="grid place-items-center w-10 h-10 rounded-xl bg-background overflow-hidden shadow-md">
            <img src={logoUrl} alt="ResearchMate" className="w-full h-full object-contain" />
          </span>
          <span className="font-semibold text-xl tracking-tight">ResearchMate</span>
        </Link>
        <p className="text-center text-sm text-muted-foreground mb-7 flex items-center justify-center gap-2">
          <span className="status-dot w-1.5 h-1.5 rounded-full bg-[hsl(var(--success))] text-[hsl(var(--success))]" />
          Your research agent is standing by
        </p>

        <div className="rounded-2xl border border-border glass p-6 shadow-lg">

          <Tabs defaultValue="signin">
            <TabsList className="grid grid-cols-2 w-full mb-6">
              <TabsTrigger value="signin">Sign in</TabsTrigger>
              <TabsTrigger value="signup">Sign up</TabsTrigger>
            </TabsList>

            <TabsContent value="signin">
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="si-email">Email</Label>
                  <Input id="si-email" name="email" type="email" autoComplete="email" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="si-pass">Password</Label>
                  <Input id="si-pass" name="password" type="password" autoComplete="current-password" required />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Sign in
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup">
              <form onSubmit={handleSignUp} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="su-name">Display name</Label>
                  <Input id="su-name" name="name" type="text" autoComplete="name" required maxLength={80} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-email">Email</Label>
                  <Input id="su-email" name="email" type="email" autoComplete="email" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-pass">Password</Label>
                  <Input id="su-pass" name="password" type="password" autoComplete="new-password" required minLength={8} />
                  <p className="text-xs text-muted-foreground">At least 8 characters.</p>
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Create account
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
