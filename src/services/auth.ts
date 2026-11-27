
const API_URL = import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL;
const COOKIE_NAME = "xten_session";
const DEFAULT_SESSION_SECONDS = 8 * 60 * 60;

export interface AuthUser {
  userId: string;
  email: string;
  name: string;
}

interface AuthResponse {
  success: boolean;
  message?: string;
  token?: string;
  user?: AuthUser;
  expiresIn?: number;
}

function setCookie(token: string, maxAge: number): void {
  document.cookie =
    `${COOKIE_NAME}=${encodeURIComponent(token)}; ` +
    `Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`;
}

export function getSessionToken(): string | null {
  const prefix = `${COOKIE_NAME}=`;

  const item = document.cookie
    .split("; ")
    .find(cookie => cookie.startsWith(prefix));

  if (!item) return null;

  try {
    return decodeURIComponent(item.substring(prefix.length));
  } catch {
    return null;
  }
}

export function clearSessionCookie(): void {
  document.cookie =
    `${COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax; Secure`;
}

async function post(
  action: string,
  fields: Record<string, string> = {}
): Promise<AuthResponse> {
  if (!API_URL) {
    throw new Error("Google Apps Script URL is missing from .env");
  }

  const body = new URLSearchParams({ action, ...fields });

  const response = await fetch(API_URL, {
    method: "POST",
    body,
    redirect: "follow"
  });

  if (!response.ok) {
    throw new Error("Authentication service is unavailable.");
  }

  return (await response.json()) as AuthResponse;
}

export async function login(
  username: string,
  password: string
): Promise<AuthResponse> {
  const result = await post("login", { username, password });
  if (result.success && result.token && result.user) {
    setCookie(
      result.token,
      result.expiresIn ?? DEFAULT_SESSION_SECONDS
    );
  }

  return result;
}

export async function checkSession(): Promise<AuthResponse> {
  const token = getSessionToken();

  if (!token) {
    return { success: false, message: "Please sign in." };
  }

  try {
    const result = await post("validateSession", { token });

    if (!result.success) {
      clearSessionCookie();
    }

    return result;
  } catch {
    // Fail closed when the session cannot be verified.
    return {
      success: false,
      message: "Could not verify your session."
    };
  }
}

export async function logout(): Promise<void> {
  const token = getSessionToken();

  clearSessionCookie();

  if (!token) return;

  try {
    await post("logout", { token });
  } catch {
    // Local logout is complete even if the server is unreachable.
  }
}
