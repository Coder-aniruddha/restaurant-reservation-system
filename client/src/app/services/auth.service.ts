import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { User } from '../models';

interface AuthResponse {
  token: string;
  user: User;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly currentUser = signal<User | null>(null);
  readonly restoreError = signal('');
  private readonly storageKey = 'terracotta-token';

  constructor(private readonly http: HttpClient) {}

  get token(): string | null {
    return localStorage.getItem(this.storageKey);
  }

  async restore(): Promise<void> {
    if (!this.token) return;
    try {
      const response = await firstValueFrom(this.http.get<{ user: User }>('/api/auth/me'));
      this.currentUser.set(response.user);
      this.restoreError.set('');
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.signOut();
      } else {
        this.restoreError.set('Unable to verify your saved session. Check the API and sign in again.');
      }
    }
  }

  async signIn(credentials: { name?: string; email: string; password: string }, register = false): Promise<User> {
    this.restoreError.set('');
    const response = await firstValueFrom(
      this.http.post<AuthResponse>(`/api/auth/${register ? 'register' : 'login'}`, credentials)
    );
    localStorage.setItem(this.storageKey, response.token);
    this.currentUser.set(response.user);
    return response.user;
  }

  signOut(): void {
    localStorage.removeItem(this.storageKey);
    this.currentUser.set(null);
    this.restoreError.set('');
  }
}
