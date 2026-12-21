import { randomInt } from "node:crypto";

// Tanpa karakter membingungkan: huruf besar tanpa I dan O, huruf kecil tanpa l dan o, angka 2-9.
export const PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZ" + "abcdefghijkmnpqrstuvwxyz" + "23456789";
export const PASSWORD_LENGTH = 12;

/** randomInt Node menghindari modulo bias. Pembangkit angka bisa disuntik untuk uji. */
export function generatePassword(
  random: (maxExclusive: number) => number = (max) => randomInt(max)
): string {
  let result = "";
  for (let i = 0; i < PASSWORD_LENGTH; i += 1) {
    result += PASSWORD_ALPHABET[random(PASSWORD_ALPHABET.length)];
  }
  return result;
}
