/** O e-mail é guardado e procurado sempre em minúsculas. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}
