import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@/components/theme-provider";
import { AppShell } from "@/components/layout/app-shell";
import { usePathname } from "./router";
import Workbench from "@/app/page";
import Drafts from "@/app/action-drafts/page";
import Issues from "@/app/issues/page";
import PullRequests from "@/app/pull-requests/page";
import CI from "@/app/ci/page";
import Knowledge from "@/app/knowledge/page";
import KnowledgeDetail from "@/app/knowledge/[id]/page";
import Rag from "@/app/rag/page";
import Graph from "@/app/code-graph/page";
import Runs from "@/app/workflow-runs/page";
import Reports from "@/app/reports/page";
import Evals from "@/app/evals/page";
import Repos from "@/app/repos/page";
import Workspaces from "@/app/workspaces/page";
import Chat from "@/app/chat/page";

const pages = new Map(Object.entries({
  "/": Workbench, "/action-drafts": Drafts, "/issues": Issues, "/pull-requests": PullRequests,
  "/ci": CI, "/knowledge": Knowledge, "/rag": Rag, "/code-graph": Graph, "/workflow-runs": Runs,
  "/reports": Reports, "/evals": Evals, "/repos": Repos, "/workspaces": Workspaces, "/chat": Chat
}));

function App() {
  const path = usePathname();
  const Page = path.startsWith("/knowledge/") ? KnowledgeDetail : pages.get(path) || Workbench;
  return <ThemeProvider><AppShell><Page /></AppShell></ThemeProvider>;
}

if (window.parent !== window) {
  window.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.repeat || event.isComposing || event.defaultPrevented) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
    window.parent.postMessage({ type: "lz-eject" }, location.protocol === "file:" ? "*" : location.origin);
  });
}

createRoot(document.getElementById("root")).render(<App />);
