// src/app/services/http-context.ts
import { HttpContextToken } from '@angular/common/http';

/**
 * Marca uma requisição que trata o próprio erro na tela. O interceptor ainda
 * reemite o erro, mas não duplica a mensagem num toast global.
 */
export const SILENT_ERROR = new HttpContextToken<boolean>(() => false);
