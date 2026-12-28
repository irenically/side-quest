import { createClient } from "@supabase/supabase-js";
import { SideQuestHousehold } from "./features/households/SideQuestHousehold";
import { sharedConfiguration } from "./lib/household";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HouseholdApp } from "./features/households/HouseholdApp";
import "./styles/global.css";
import { AppTheme } from "./styles/theme";
const config = import.meta.env.VITE_SIDE_QUEST_SIGN_IN === "true"
  ? sharedConfiguration()
  : null;
const sideQuest = config && createClient(config.url, config.key, {
  auth: { storageKey: "side-quest-auth-v1", detectSessionInUrl: false },
});
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppTheme>
      {sideQuest ? <SideQuestHousehold client={sideQuest} /> : <HouseholdApp />}
    </AppTheme>
  </StrictMode>,
);
