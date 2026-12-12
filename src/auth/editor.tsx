import { createContext, type ReactNode, use, useState } from "react";
import { useNavigate } from "react-router";
import { LoginSheet } from "../components/LoginSheet.tsx";
import { authClient } from "./client.ts";

export type EditorStatus = "unknown" | "anonymous" | "editor";

interface EditorAccess {
  status: EditorStatus;
  /** Goes to an edit screen, asking to log in first when needed. */
  requestEdit: (path: string) => void;
}

export const EditorContext = createContext<EditorAccess>({
  status: "anonymous",
  requestEdit: () => {},
});

export function EditorProvider({ children }: { children: ReactNode }) {
  const session = authClient.useSession();
  const navigate = useNavigate();
  const [pending, setPending] = useState<string | null>(null);
  const status: EditorStatus = session.isPending
    ? "unknown"
    : session.data
      ? "editor"
      : "anonymous";

  const requestEdit = (path: string) => {
    if (status === "editor") {
      navigate(path);
    } else {
      setPending(path);
    }
  };

  return (
    <EditorContext value={{ status, requestEdit }}>
      {children}
      {pending && (
        <LoginSheet
          onClose={() => setPending(null)}
          onLoggedIn={() => {
            setPending(null);
            navigate(pending);
          }}
        />
      )}
    </EditorContext>
  );
}

export function useEditor(): EditorAccess {
  return use(EditorContext);
}
