// Ecrã de entrada (login / criar conta) e ecrã sem configuração (modo demonstração)
import { Component, inject, output, signal } from '@angular/core';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  template: `
    <form class="auth" (submit)="$event.preventDefault(); submit(email.value, pw.value)">
      <div class="logo">€</div>
      <h1>Money</h1>
      <input #email type="email" placeholder="Email" autocomplete="username" required>
      <input #pw type="password" placeholder="Palavra-passe" [attr.autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'" required minlength="6">
      <button class="btn primary" type="submit" [disabled]="busy()">{{ mode() === 'login' ? 'Entrar' : 'Criar conta' }}</button>
      <button class="btn link" type="button" (click)="mode.set(mode() === 'login' ? 'signup' : 'login'); msg.set('')">
        {{ mode() === 'login' ? 'Primeira vez? Criar conta' : 'Já tenho conta' }}</button>
      <p class="muted small">{{ msg() }}</p>
    </form>`,
})
export class LoginComponent {
  private auth = inject(AuthService);
  readonly loggedIn = output<void>();
  protected mode = signal<'login' | 'signup'>('login');
  protected msg = signal('');
  protected busy = signal(false);

  async submit(email: string, password: string) {
    this.busy.set(true);
    this.msg.set('Aguarda…');
    if (this.mode() === 'login') {
      const err = await this.auth.signIn(email, password);
      this.msg.set(err || '');
      if (!err) this.loggedIn.emit();
    } else {
      const r = await this.auth.signUp(email, password);
      if (r.error) this.msg.set(r.error);
      else if (r.needsConfirmation) this.msg.set('Conta criada. Confirma o email e depois entra.');
      else this.loggedIn.emit();
    }
    this.busy.set(false);
  }
}

@Component({
  selector: 'app-setup-missing',
  template: `
    <div class="auth">
      <div class="logo">€</div>
      <h1>Money</h1>
      <p class="muted">Falta configurar o Supabase em <code>src/environments/environment.ts</code>.</p>
      <button class="btn primary" (click)="demo.emit()">Experimentar em modo demonstração</button>
      <p class="muted small">No modo demonstração os dados ficam só neste dispositivo.</p>
    </div>`,
})
export class SetupMissingComponent {
  readonly demo = output<void>();
}
