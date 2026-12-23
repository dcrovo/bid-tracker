import { HttpErrorResponse } from '@angular/common/http';
import { texts } from './texts';

/** The reason the server gives for people to read, or that it could not be reached. */
export function problemOf(error: unknown): string {
  const detail = error instanceof HttpErrorResponse ? error.error?.detail : null;
  return typeof detail === 'string' ? detail : texts.general.sinConexion;
}
