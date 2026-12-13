import { Component, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { errorMessage } from '../shared/error-message';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule],
  template: `
    <main class="login-page">
      <section class="login-visual">
        <a class="brand login-brand" href="/login"><span class="brand-mark">✳</span><span>terracotta<small>THE NEIGHBORHOOD TABLE</small></span></a>
        <div class="visual-copy">
          <span class="eyebrow"><span class="eyebrow-line"></span>GOOD FOOD. GOOD COMPANY.</span>
          <h1>A seat at<br>our table.</h1>
          <p>Seasonal plates, warm welcomes, and the kind of evening you wish would last a little longer.</p>
          <div class="restaurant-facts"><span>⌖ Brooklyn, New York</span><span>◷ Dinner, daily from 5pm</span></div>
        </div>
        <div class="visual-bottom"><span class="review-stars">★★★★★</span><span>“Our favorite little corner of the neighborhood.”</span></div>
        <div class="visual-decoration decoration-one"></div><div class="visual-decoration decoration-two"></div>
      </section>
      <section class="login-panel">
        <div class="login-form-wrap">
          <div class="mobile-brand"><span class="brand-mark">✳</span> terracotta</div>
          <span class="eyebrow form-eyebrow">{{ register() ? 'COME ON IN' : 'A WARM WELCOME BACK' }}</span>
          <h2>{{ register() ? 'Join us at the table.' : 'Good to see you.' }}</h2>
          <p class="login-subtitle">{{ register() ? 'Create an account to book your next lovely evening.' : 'Sign in to manage your reservations and find your next favorite.' }}</p>
          <form [formGroup]="form" (ngSubmit)="submit()">
            @if (register()) {
              <label>Full name<input formControlName="name" maxlength="80" autocomplete="name" placeholder="Your name"></label>
            }
            <label>Email address<input formControlName="email" type="email" maxlength="254" autocomplete="email" placeholder="you@example.com"></label>
            <label>Password<input formControlName="password" type="password" [attr.autocomplete]="register() ? 'new-password' : 'current-password'" [placeholder]="register() ? 'At least 8 characters' : 'Your password'"></label>
            @if (submitted() && form.invalid) { <div class="form-error" role="alert">Enter a valid email and a password of at least 8 characters.</div> }
            @if (auth.restoreError()) { <div class="form-error" role="alert">{{ auth.restoreError() }}</div> }
            @if (error()) { <div class="form-error" role="alert">{{ error() }}</div> }
            <button class="button button-primary login-submit" type="submit" [disabled]="loading()">{{ loading() ? 'One moment…' : (register() ? 'Create account' : 'Sign in') }}<span>→</span></button>
          </form>
          <div class="auth-switch">{{ register() ? 'Already have an account?' : 'New to Terracotta?' }} <button type="button" (click)="toggleMode()">{{ register() ? 'Sign in' : 'Create an account' }}</button></div>
          <div class="member-perks"><div>✓ Easy reservation management</div><div>✓ All your plans, in one place</div></div>
        </div>
        <div class="login-footer">A little neighborhood place, made with love.</div>
      </section>
    </main>
  `,
})
export class LoginPage {
  readonly register = signal(false);
  readonly submitted = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(8)] }),
  });

  constructor(readonly auth: AuthService, private readonly router: Router) {}

  toggleMode(): void {
    this.register.update((value) => !value);
    this.error.set('');
    this.submitted.set(false);
    if (this.register()) {
      this.form.controls.name.setValidators([Validators.required, Validators.maxLength(80)]);
    } else {
      this.form.controls.name.setValidators([Validators.maxLength(80)]);
    }
    this.form.controls.name.updateValueAndValidity();
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const { name, email, password } = this.form.getRawValue();
      const user = await this.auth.signIn(
        { name, email, password },
        this.register()
      );
      await this.router.navigateByUrl(user.role === 'admin' ? '/admin' : '/reservations');
    } catch (error) {
      this.error.set(errorMessage(error, 'Unable to sign in. Please try again.'));
    } finally {
      this.loading.set(false);
    }
  }
}
