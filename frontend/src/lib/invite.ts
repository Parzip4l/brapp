/** Link undangan yang dipakai QR & tombol bagikan. Dibuka di HP lain → login/daftar → langsung bergabung. */
export function inviteLink(code: string): string {
  return `${location.origin}${location.pathname}#/gabung/${code}`;
}
