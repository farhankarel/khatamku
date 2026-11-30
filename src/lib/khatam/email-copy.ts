import type { EmailStatusValue } from "./types";

export const EMAIL_STATUS_COPY: Record<EmailStatusValue, string> = {
  PENDING: "Khatam ID berhasil dibuat. Email sedang diproses.",
  SENDING: "Khatam ID berhasil dibuat. Email sedang diproses.",
  ACCEPTED: "Khatam ID sudah dikirimkan ke email kamu. Cek kotak masuk atau folder spam.",
  DELIVERED: "Email Khatam ID telah diterima oleh server email tujuan. Cek kotak masuk kamu.",
  FAILED: "Khatam ID berhasil dibuat, tetapi email belum berhasil dikirim. Coba kirim ulang.",
  BOUNCED: "Email tidak dapat diterima oleh alamat tujuan. Simpan Khatam ID kamu.",
};

export const DEV_EMAIL_COPY =
  "Khatam ID berhasil dibuat. Mode pengembangan: email TIDAK dikirim sungguhan (hanya ditulis ke berkas lokal).";
