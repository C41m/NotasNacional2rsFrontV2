import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * Guard único: autenticação, troca obrigatória de senha e papéis.
 * Uso: data: { publicOnly: true } | { mustChange: true } | { roles: [...] }
 */
export const authGuard: CanActivateFn = route => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.ensureLoaded().pipe(
    map(user => {
      if (route.data['publicOnly']) {
        return user ? router.createUrlTree(['/']) : true;
      }
      if (!user) return router.createUrlTree(['/login']);

      if (route.data['mustChange']) {
        return user.must_change_password ? true : router.createUrlTree(['/']);
      }
      if (user.must_change_password) {
        return router.createUrlTree(['/trocar-senha']);
      }

      const roles = route.data['roles'] as string[] | undefined;
      if (roles && !roles.includes(user.role)) {
        return router.createUrlTree([user.role === 'empresa' ? '/painel' : '/']);
      }
      return true;
    })
  );
};
