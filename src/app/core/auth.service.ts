// Login com o Supabase (email + palavra-passe)
import { Injectable, signal } from '@angular/core';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly configured = !!(environment.supabaseUrl && environment.supabaseKey);
  readonly client: SupabaseClient | null = this.configured
    ? createClient(environment.supabaseUrl, environment.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } })
    : null;
  readonly user = signal<User | null>(null);

  async currentUser(): Promise<User | null> {
    if (!this.client) return null;
    const { data } = await this.client.auth.getSession();
    this.user.set(data.session?.user ?? null);
    return this.user();
  }

  /** Devolve uma mensagem de erro em português, ou null se correu bem */
  async signIn(email: string, password: string): Promise<string | null> {
    const { data, error } = await this.client!.auth.signInWithPassword({ email, password });
    if (error) return /invalid login/i.test(error.message) ? 'Email ou palavra-passe errados.' : error.message;
    this.user.set(data.user);
    return null;
  }

  async signUp(email: string, password: string): Promise<{ error: string | null; needsConfirmation: boolean }> {
    const { data, error } = await this.client!.auth.signUp({
      email, password, options: { emailRedirectTo: location.origin + location.pathname },
    });
    if (error) {
      const msg = /signups? not allowed/i.test(error.message)
        ? 'Para já, só é possível entrar por convite. Pede a quem gere a app para te adicionar.'
        : error.message;
      return { error: msg, needsConfirmation: false };
    }
    if (data.session) this.user.set(data.user);
    return { error: null, needsConfirmation: !data.session };
  }

  async updatePassword(password: string): Promise<string | null> {
    const { error } = await this.client!.auth.updateUser({ password });
    return error ? error.message : null;
  }

  async signOut() {
    await this.client?.auth.signOut();
    this.user.set(null);
  }
}
