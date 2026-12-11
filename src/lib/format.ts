export function rupiah(n: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(n);
}

export function tanggal(id: string | Date): string {
  const d = typeof id === "string" ? new Date(id) : id;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function tanggalJamWIB(date: Date): string {
  const teks = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
  return `${teks} WIB`;
}

/** YYYY-MM-DD (zona WIB) untuk input tanggal, sekian hari dari sekarang. */
export const tanggalInput = (daysAhead = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(Date.now() + daysAhead * 86_400_000);
