import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/fraunces/opsz-italic.css";
import "@fontsource-variable/inter/wght.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App.tsx";
import { EditorProvider } from "./auth/editor.tsx";
import { BookProvider } from "./data/book.tsx";
import { installBackClose } from "./lib/backClose.ts";
import { applyTheme, readTheme } from "./lib/theme.ts";
import { OfflineProvider } from "./offline/OfflineProvider.tsx";
import "./styles.css";
import "./motion.css";

applyTheme(readTheme());
// Before the router, so Vorige can close an open sheet first (TASK-119).
installBackClose();

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root element");
}

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <BookProvider>
        <OfflineProvider>
          <EditorProvider>
            <App />
          </EditorProvider>
        </OfflineProvider>
      </BookProvider>
    </BrowserRouter>
  </StrictMode>,
);
