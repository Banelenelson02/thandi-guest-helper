import { useEffect, useState, type FormEvent } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { OwnerDashboard } from "./dashboard";
import { createEmptyDashboard } from "./mock-service";
import type { DashboardData } from "./model";
import { Field, Panel, control } from "./ui";

type Workspace = { id: string; revision: number; dashboard: DashboardData | null };

const testUrl = import.meta.env.VITE_OWNER_TEST_SUPABASE_URL;
const testKey = import.meta.env.VITE_OWNER_TEST_SUPABASE_PUBLISHABLE_KEY;
const configured = Boolean(testUrl || testKey);

function ConnectedDashboard() {
  const [client, setClient] = useState<SupabaseClient>();
  const [workspace, setWorkspace] = useState<Workspace>();
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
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
      unsubscribe?.();
    };
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const result = await client.auth.signInWithPassword({
        email: String(fields.get("email")).trim(),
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
        <Panel title="Cosy Corner owner sign-in">
          <form onSubmit={signIn} className="grid gap-4">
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
            <Field label="Password">
              <input
                className={control}
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            {message && (
              <p className="text-sm text-red-300" role="alert">
                {message}
              </p>
            )}
            <Button className="min-h-11" disabled={busy || !client} type="submit">
              {busy ? "Checking access…" : "Sign in"}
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

async function readOwner(client: SupabaseClient): Promise<Workspace> {
  const {
    data: { user },
    error: sessionError,
  } = await client.auth.getUser();
  if (sessionError || !user) throw new Error("Please sign in again.");
  const { data, error } = await client
    .from("owner_dashboard_workspace")
    .select("id, revision, dashboard")
    .eq("owner_id", user.id)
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
