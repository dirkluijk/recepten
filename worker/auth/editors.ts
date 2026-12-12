/** EDITOR_EMAILS is a comma-separated list kept as a secret, never in the repo. */
export function editorEmails(env: Pick<Env, "EDITOR_EMAILS">): Set<string> {
  return new Set(
    (env.EDITOR_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isEditor(env: Pick<Env, "EDITOR_EMAILS">, email: string): boolean {
  return editorEmails(env).has(email.trim().toLowerCase());
}
