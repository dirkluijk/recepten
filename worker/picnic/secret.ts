// The Picnic auth key at rest: AES-GCM with a key derived from the Worker secret PICNIC_KEY_SECRET.
// The additional data ties a ciphertext to this use, so it cannot be swapped in elsewhere.

const additionalData = new TextEncoder().encode("recepten:picnic-auth-key");

async function aesKey(secret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

export async function seal(secret: string, plain: string): Promise<{ cipher: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    await aesKey(secret),
    new TextEncoder().encode(plain),
  );
  return { cipher: toBase64(new Uint8Array(cipher)), iv: toBase64(iv) };
}

/** The plain key, or null when it cannot be opened (another secret, a damaged row). */
export async function open(secret: string, cipher: string, iv: string): Promise<string | null> {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(iv), additionalData },
      await aesKey(secret),
      fromBase64(cipher),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}
