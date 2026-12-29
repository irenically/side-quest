import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import { AppLayout } from "../../components/AppLayout";
import { sharedRepository } from "../../lib/repository";
import { App } from "../shopping-list/App";

type Household = { id: string; name: string };
type State =
  | { status: "loading" | "signed-out" | "unlinked" | "error" }
  | { status: "ready"; household: Household };

export function SideQuestHousehold({ client, sideQuestUrl, onBack }: { client: SupabaseClient; sideQuestUrl?: string; onBack?: () => void }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [repository] = useState(() => sharedRepository(client));
  const [retry, setRetry] = useState(0);
  const sideQuest = sideQuestUrl ?? new URL("../", window.location.href).href;

  useEffect(() => {
    let current = 0;
    let activeUser: string | null = null;
    let disposed = false;
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED") return;
      if (!session) {
        activeUser = null;
        ++current;
        setState({ status: "signed-out" });
        return;
      }
      if (session.user.id === activeUser) return;
      activeUser = session.user.id;
      const request = ++current;
      setState({ status: "loading" });
      // Run outside the auth callback so the query can acquire the auth lock.
      void Promise.resolve().then(async () => {
        const { data, error } = await client.rpc("sq_cart_open");
        if (disposed || request !== current) return;
        const household = data as Household | null;
        setState(error ? { status: "error" } : household
          ? { status: "ready", household }
          : { status: "unlinked" });
      }).catch(() => {
        if (!disposed && request === current) setState({ status: "error" });
      });
    });
    return () => {
      disposed = true;
      subscription.unsubscribe();
    };
  }, [client, retry]);

  if (state.status === "ready")
    return (
      <App
        key={state.household.id}
        repository={repository}
        householdControls={
          <div className="household-header-row">
            <span className="household-name">{state.household.name}</span>
            <Button component={onBack ? 'button' : 'a'} href={onBack ? undefined : sideQuest} onClick={onBack}>Back to Side Quest</Button>
          </div>
        }
      />
    );

  return (
    <AppLayout>
      <section className="quest household-setup" aria-busy={state.status === "loading"}>
        {state.status === "loading" && <LinearProgress aria-label="Opening shopping list" />}
        {state.status === "signed-out" && <p>Sign in to Side Quest to open your shopping list.</p>}
        {state.status === "unlinked" && <p>Your Side Quest crew has no linked shopping list.</p>}
        {state.status === "error" && (
          <>
            <Alert severity="error">Could not open your shopping list.</Alert>
            <Button onClick={() => { setState({ status: "loading" }); setRetry(retry + 1); }}>Try again</Button>
          </>
        )}
        <Button component={onBack ? 'button' : 'a'} href={onBack ? undefined : sideQuest} onClick={onBack}>Open Side Quest</Button>
      </section>
    </AppLayout>
  );
}
