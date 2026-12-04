import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { OwnerDashboard } from "./dashboard";
import { createEmptyDashboard } from "./mock-service";
import type { DashboardData } from "./model";
import { readPasswordLink, type PasswordLink } from "./password-link";
import { Field, Panel, control } from "./ui";

type Workspace = { id: string; revision: number; dashboard: DashboardData | null };

const testUrl = import.meta.env.VITE_OWNER_TEST_SUPABASE_URL;
const testKey = import.meta.env.VITE_OWNER_TEST_SUPABASE_PUBLISHABLE_KEY;
const configured = Boolean(testUrl || testKey);
const invalidPasswordLink = "This link is incomplete or expired. Request a new password link.";
type SetupLink = Exclude<PasswordLink, { kind: "invalid" }>;

function ConnectedDashboard() {
  const [client, setClient] = useState<SupabaseClient>();
  const [workspace, setWorkspace] = useState<Workspace>();
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [resetMode, setResetMode] = useState(false);
  const [setupLink, setSetupLink] = useState<SetupLink>();
  const pendingLink = useRef<PasswordLink | null | undefined>(undefined);
  const setupUser = useRef<string | undefined>(undefined);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    function presentPasswordLink(link: PasswordLink) {
      pendingLink.current = link;
      window.history.replaceState(window.history.state, "", window.location.pathname);
      setupUser.current = undefined;
      setWorkspace(undefined);
      setMessage(link.kind === "invalid" ? invalidPasswordLink : "");
      setResetMode(link.kind === "invalid");
      setSetupLink(link.kind === "invalid" ? undefined : link);
    }
    function handleHashChange() {
      const link = readPasswordLink(window.location.hash);
      if (link && active) presentPasswordLink(link);
    }
    window.addEventListener("hashchange", handleHashChange);
    async function restore() {
      try {
        if (!testUrl || !testKey?.startsWith("sb_publishable_")) {
          throw new Error("Set the test URL and publishable key to connect the dashboard.");
        }
        const url = new URL(testUrl);
        if (url.hostname === "mlibkcdberelowauxxox.supabase.co") {
          throw new Error("Use a separate test Supabase project.");
        }
        const connection = createClient(testUrl, testKey, {
          auth: { storageKey: "cosy-owner-test", detectSessionInUrl: false },
        });
        const {
          data: { subscription },
        } = connection.auth.onAuthStateChange((event) => {
          if (active && event === "SIGNED_OUT") setWorkspace(undefined);
        });
        unsubscribe = () => subscription.unsubscribe();
        if (!active) return;
        setClient(connection);
        if (pendingLink.current === undefined) {
          const link = readPasswordLink(window.location.hash);
          if (link) presentPasswordLink(link);
          else pendingLink.current = null;
        }
        if (pendingLink.current) return;
        const {
          data: { session },
        } = await connection.auth.getSession();
        if (session && active) {
          const owner = await readOwner(connection);
          if (active) setWorkspace(owner);
        }
      } catch (error) {
        if (active)
          setMessage(error instanceof Error ? error.message : "Unable to load dashboard.");
      } finally {
        if (active) setBusy(false);
      }
    }
    void restore();
    return () => {
      active = false;
      window.removeEventListener("hashchange", handleHashChange);
      unsubscribe?.();
    };
  }, []);

  async function submitSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const email = String(fields.get("email")).trim();
      if (resetMode) {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: new URL("/admin", window.location.origin).href,
        });
        if (error?.status === 429)
          throw new Error("Please wait a minute before requesting another link.");
        if (error && (!error.status || error.status >= 500))
          throw new Error("Could not send a password link. Please try again.");
        setMessage("If this email can access the dashboard, check your inbox for a password link.");
        return;
      }
      const result = await client.auth.signInWithPassword({
        email,
        password: String(fields.get("password")),
      });
      if (result.error) throw new Error("Sign-in failed. Check your email and password.");
      setWorkspace(await readOwner(client));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !setupLink || busy) return;
    const password = String(new FormData(event.currentTarget).get("password"));
    setBusy(true);
    setMessage("");
    try {
      if (!setupUser.current) {
        const result =
          setupLink.kind === "otp"
            ? await client.auth.verifyOtp({
                token_hash: setupLink.token_hash,
                type: setupLink.type,
              })
            : await client.auth.setSession({
                access_token: setupLink.access_token,
                refresh_token: setupLink.refresh_token,
              });
        if (result.error || !result.data.user) throw new Error(invalidPasswordLink);
        setupUser.current = result.data.user.id;
      }
      const authorisedWorkspace = await readOwner(client, setupUser.current);
      const { error } = await client.auth.updateUser({ password });
      if (error) throw new Error("Could not save that password. Try a different password.");
      pendingLink.current = null;
      setupUser.current = undefined;
      setSetupLink(undefined);
      setWorkspace(authorisedWorkspace);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not finish password setup.");
    } finally {
      setBusy(false);
    }
  }

  function showResetForm() {
    pendingLink.current = null;
    setupUser.current = undefined;
    setSetupLink(undefined);
    setResetMode(true);
    setMessage("");
  }

  if (setupLink) {
    return (
      <main className="grid min-h-dvh place-items-center bg-neutral-950 p-4 text-neutral-100">
        <div className="w-full max-w-md">
          <Panel title="Set your dashboard password">
            <form onSubmit={savePassword} className="grid gap-4">
              <Field label="New dashboard password">
                <input
                  className={control}
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  required
                />
              </Field>
              <p className="text-sm text-neutral-300">Use at least 12 characters.</p>
              {message && (
                <p className="text-sm text-red-300" role="alert">
                  {message}
                </p>
              )}
              <Button className="min-h-11" disabled={busy} type="submit">
                Save password
              </Button>
              <Button variant="ghost" type="button" disabled={busy} onClick={showResetForm}>
                Request a new link
              </Button>
            </form>
          </Panel>
        </div>
      </main>
    );
  }

  if (client && workspace) {
    const connection = client;
    const current = workspace;
    return (
      <OwnerDashboard
        initialData={hydrateDashboard(current.dashboard)}
        signOut={async () => {
          const result = await connection.auth.signOut({ scope: "local" });
          if (result.error) throw result.error;
          setWorkspace(undefined);
        }}
        persist={async (operation) => {
          const { data, error } = await connection
            .rpc("apply_owner_workspace_operation", {
              expected_revision: current.revision,
              operation,
            })
            .single<Workspace>();
          if (error?.code === "40001")
            throw new Error("The dashboard changed in another session. Refresh before saving.");
          if (error || !data?.dashboard)
            throw new Error("The dashboard could not save. The change was not confirmed.");
          setWorkspace(data);
          return hydrateDashboard(data.dashboard);
        }}
      />
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-neutral-950 p-4 text-neutral-100">
      <div className="w-full max-w-md">
        <Panel title={resetMode ? "Reset your dashboard password" : "Cosy Corner owner sign-in"}>
          <form onSubmit={submitSignIn} className="grid gap-4">
            <p className="text-sm text-neutral-400">Test dashboard</p>
            <Field label="Email">
              <input
                className={control}
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </Field>
            {!resetMode && (
              <Field label="Password">
                <input
                  className={control}
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Field>
            )}
            {message && (
              <p className="text-sm text-red-300" role="alert">
                {message}
              </p>
            )}
            <Button className="min-h-11" disabled={busy || !client} type="submit">
              {busy ? "Please wait…" : resetMode ? "Send password link" : "Sign in"}
            </Button>
            <Button
              variant="ghost"
              type="button"
              disabled={busy}
              onClick={() => {
                setResetMode(!resetMode);
                setMessage("");
              }}
            >
              {resetMode ? "Back to sign-in" : "Forgot password?"}
            </Button>
          </form>
        </Panel>
      </div>
    </main>
  );
}

function hydrateDashboard(saved: DashboardData | null): DashboardData {
  const initial = createEmptyDashboard();
  if (!saved) return initial;
  return {
    ...saved,
    rooms: initial.rooms.map((room) => {
      const settings = saved.rooms.find(({ id }) => id === room.id);
      return settings
        ? { ...room, name: settings.name, description: settings.description, notes: settings.notes }
        : room;
    }),
  };
}

async function readOwner(client: SupabaseClient, expectedUser?: string): Promise<Workspace> {
  const {
    data: { user },
    error: sessionError,
  } = await client.auth.getUser();
  if (sessionError || !user || (expectedUser && user.id !== expectedUser))
    throw new Error("Please sign in again.");
  const { data, error } = await client
    .from("owner_dashboard_workspace")
    .select("id, revision, dashboard")
    .maybeSingle();
  if (error) throw new Error("Unable to load the test workspace. Check the database setup.");
  if (!data) {
    await client.auth.signOut({ scope: "local" });
    throw new Error("This account has no owner access.");
  }
  return data as Workspace;
}

export function OwnerDashboardEntry() {
  return configured ? <ConnectedDashboard /> : <OwnerDashboard />;
}
