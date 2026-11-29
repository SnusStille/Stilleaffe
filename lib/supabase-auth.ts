import { admin } from '@/lib/secrets';
import { passwordFor, verifyPassword } from '@/lib/auth';
import { getUser } from '@/lib/users';
import { evaluatePasswordStrength, type PasswordStrengthResult } from '@/lib/password-strength';

export { evaluatePasswordStrength, type PasswordStrengthResult };

export function authEmailFor(username: string): string {
  const clean = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return `${clean}@labellab.local`;
}

async function getMigratedAuthUid(username: string): Promise<string | null> {
  try {
    const { data, error } = await admin()
      .from('app_settings')
      .select('value')
      .eq('key', `auth_migrated:${username}`)
      .maybeSingle();
    if (error || !data?.value) return null;
    return String(data.value).trim() || null;
  } catch {
    return null;
  }
}

/**
 * Verifies user credentials safely:
 * - If user has set a password via Supabase Auth (`auth_migrated:<username>`), verifies via Supabase GoTrue `signInWithPassword`.
 * - Otherwise verifies against Vercel Secrets (`passwordFor(username)`).
 * - Never stores passwords or hashes in public database tables.
 */
export async function verifyUserCredentials(username: string, password: string): Promise<boolean> {
  if (!username || username === 'kvist' || !password) return false;
  const user = await getUser(username);
  if (!user) return false;

  const migratedUid = await getMigratedAuthUid(username);
  if (migratedUid) {
    try {
      const sb = admin();
      const { data, error } = await sb.auth.signInWithPassword({
        email: authEmailFor(username),
        password,
      });
      return !error && Boolean(data?.user?.id);
    } catch {
      return false;
    }
  }

  const stored = passwordFor(username);
  return verifyPassword(password, stored);
}

/**
 * Updates the user's password inside Supabase Auth (`auth.users`) after verifying current password.
 * Creates the Supabase Auth identity automatically on first password change.
 */
export async function changePasswordViaSupabaseAuth(params: {
  username: string;
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true; authMode: 'supabase-auth' } | { ok: false; status: number; error: string }> {
  const username = params.username.trim().toLowerCase();
  if (!username || username === 'kvist') {
    return { ok: false, status: 403, error: 'Åtkomst nekad.' };
  }

  const user = await getUser(username);
  if (!user) {
    return { ok: false, status: 404, error: 'Användaren hittades inte.' };
  }

  if (params.currentPassword === params.newPassword) {
    return { ok: false, status: 400, error: 'Det nya lösenordet måste skilja sig från nuvarande lösenord.' };
  }

  const strength = evaluatePasswordStrength(params.newPassword);
  if (!strength.valid) {
    return {
      ok: false,
      status: 400,
      error: 'Lösenordet måste innehålla minst 8 tecken samt stor bokstav, liten bokstav och siffra/specialtecken.',
    };
  }

  const currentValid = await verifyUserCredentials(username, params.currentPassword);
  if (!currentValid) {
    return { ok: false, status: 401, error: 'Nuvarande lösenord stämmer inte.' };
  }

  let sb: ReturnType<typeof admin>;
  try {
    sb = admin();
  } catch (e: any) {
    return { ok: false, status: 503, error: 'Databasen är inte konfigurerad: ' + (e?.message || 'okänt fel') };
  }

  const email = authEmailFor(username);
  let uid = await getMigratedAuthUid(username);

  if (!uid) {
    const listed = await sb.auth.admin.listUsers({ page: 1, perPage: 100 });
    if (listed.error) {
      return { ok: false, status: 500, error: 'Kunde inte nå Supabase Auth: ' + listed.error.message };
    }
    const existing = (listed.data?.users || []).find((u: any) => String(u.email || '').toLowerCase() === email);
    uid = existing?.id || null;
  }

  if (uid) {
    const updated = await sb.auth.admin.updateUserById(uid, {
      password: params.newPassword,
      user_metadata: { username: user.username, display_name: user.display_name, role: user.role },
    });
    if (updated.error) {
      return { ok: false, status: 500, error: 'Kunde inte uppdatera lösenordet i Supabase Auth: ' + updated.error.message };
    }
  } else {
    const created = await sb.auth.admin.createUser({
      email,
      password: params.newPassword,
      email_confirm: true,
      user_metadata: { username: user.username, display_name: user.display_name, role: user.role },
    });
    if (created.error || !created.data?.user?.id) {
      return { ok: false, status: 500, error: 'Kunde inte registrera Supabase Auth-användare: ' + (created.error?.message || 'okänt fel') };
    }
    uid = created.data.user.id;
  }

  // Lagrar ENDAST användarens auth_uid som migrationsflagga (aldrig lösenord/hash).
  const { error: flagErr } = await sb.from('app_settings').upsert(
    {
      key: `auth_migrated:${username}`,
      value: uid,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' },
  );
  if (flagErr) {
    return { ok: false, status: 500, error: 'Lösenord uppdaterades men status kunde inte sparas: ' + flagErr.message };
  }

  try {
    await sb.from('activity_log').insert({
      author: user.role,
      actor_username: username,
      event: 'password_changed',
      payload: { via: 'supabase_auth' },
    });
  } catch {}

  return { ok: true, authMode: 'supabase-auth' };
}

export async function getSecurityStatus(username: string): Promise<{ provider: 'supabase-auth' | 'env-secret'; email: string }> {
  const uid = await getMigratedAuthUid(username);
  return {
    provider: uid ? 'supabase-auth' : 'env-secret',
    email: authEmailFor(username),
  };
}
