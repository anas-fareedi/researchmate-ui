import { Moon, Sun, History as HistoryIcon, LogOut, User as UserIcon, Library as LibraryIcon } from "lucide-react";
import logoUrl from "@/assets/researchmate-logo.png";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/hooks/use-auth";
import { useBackendHealth } from "@/hooks/use-backend-health";
import { toast } from "sonner";
import { UploadPdfButton } from "@/components/UploadPdfButton";
import type { SearchResult } from "@/lib/api";

type Props = {
  model: string;
  onModelChange: (m: string) => void;
  onOpenHistory: () => void;
  onOpenLibrary: () => void;
  onUploaded: (doc: SearchResult) => void;
  onHome: () => void;
};

export const MODELS = ["ResearchMate-v4", "ResearchMate-v3", "ResearchMate-Lite"];


export function Header({ model, onModelChange, onOpenHistory, onOpenLibrary, onUploaded, onHome }: Props) {
  const { theme, toggle } = useTheme();
  const { user, signOut } = useAuth();
  const health = useBackendHealth();
  const email = user?.email ?? "";
  const initial = (email[0] || "?").toUpperCase();

  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl bg-background/70 border-b border-border">
      <div className="container flex items-center justify-between py-3.5 gap-4">
        <button
          onClick={onHome}
          className="flex items-center gap-2.5 group focus:outline-none"
          aria-label="ResearchMate home"
        >
          <span className="grid place-items-center w-9 h-9 rounded-xl bg-background overflow-hidden shadow-md group-hover:shadow-glow smooth">
            <img src={logoUrl} alt="ResearchMate" width={36} height={36} decoding="async" fetchPriority="high" className="w-full h-full object-contain" />
          </span>
          <span className="hidden sm:inline font-semibold text-lg tracking-tight">ResearchMate</span>
        </button>

        <div className="flex items-center gap-1 sm:gap-2">
          <UploadPdfButton onUploaded={onUploaded} />

          <Button variant="ghost" size="sm" onClick={onOpenLibrary} className="hidden sm:inline-flex">
            <LibraryIcon className="w-4 h-4 mr-1.5" />
            Library
          </Button>
          <Button variant="ghost" size="icon" onClick={onOpenLibrary} className="sm:hidden" aria-label="Library">
            <LibraryIcon className="w-4 h-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenHistory}
            className="hidden sm:inline-flex"
          >
            <HistoryIcon className="w-4 h-4 mr-1.5" />
            History
          </Button>
          <Button variant="ghost" size="icon" onClick={onOpenHistory} className="sm:hidden" aria-label="History">
            <HistoryIcon className="w-4 h-4" />
          </Button>


          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>

          <Select value={model} onValueChange={onModelChange}>
            <SelectTrigger className="hidden md:flex w-[160px] h-9 rounded-full border-border bg-card/60">
              <span className="text-xs text-muted-foreground mr-1">Model:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MODELS.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <button
            onClick={() => {
              health.check();
              toast.message(
                health.status === "online"
                  ? "Backend is online"
                  : health.status === "offline"
                    ? "Backend is unreachable"
                    : "Checking backend…",
                {
                  description: health.lastChecked
                    ? `Last checked ${health.lastChecked.toLocaleTimeString()}${health.detail ? ` · ${health.detail}` : ""}`
                    : undefined,
                },
              );
            }}
            className="hidden md:flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground smooth"
            aria-label="Check backend status"
            title="Check backend status"
          >
            <span className="relative flex w-2 h-2">
              {health.status === "online" && (
                <span className="absolute inline-flex h-full w-full rounded-full bg-[hsl(var(--success))] opacity-75 animate-ping" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  health.status === "online"
                    ? "bg-[hsl(var(--success))]"
                    : health.status === "offline"
                      ? "bg-destructive"
                      : "bg-muted-foreground animate-pulse"
                }`}
              />
            </span>
            {health.status === "online" ? "Online" : health.status === "offline" ? "Offline" : "Checking"}
          </button>


          {user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account">
                  <span className="grid place-items-center w-8 h-8 rounded-full bg-primary/15 text-primary text-sm font-medium">
                    {initial}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="flex items-center gap-2 font-normal">
                  <UserIcon className="w-4 h-4 text-muted-foreground" />
                  <span className="truncate">{email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut}>
                  <LogOut className="w-4 h-4 mr-2" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </header>
  );
}
