import { createHash } from "node:crypto";

/**
 * Real company details (phone, email, CEO name, street) from the original site.
 * Stored only as SHA-256 hashes + lengths so the repository never contains them.
 */
const FORBIDDEN: { length: number; sha256: string }[] = [
  {
    "length": 12,
    "sha256": "855bd9a3912f2e23f5e1ca6ac22bd2ffb89f06351d15382dc17e3afa407b20b3"
  },
  {
    "length": 10,
    "sha256": "9f535b7da78b37ccd80931d26901265d8d75217590d35cc43c47403e132691b1"
  },
  {
    "length": 18,
    "sha256": "420b0d00da0b96467229b2f9fa31c31d8d956adea4a6347c170f2c059b845773"
  },
  {
    "length": 3,
    "sha256": "05ac4baded7d582729fa0e17ee87e5f938b33109b71b5eca523777f7e0184bb1"
  },
  {
    "length": 6,
    "sha256": "34f72a5f66c0704aba4fef3afa4498e38507916084810e6dedf174f74c5abb5a"
  }
];

/** Returns how many forbidden strings appear in text (sliding-window hash match). */
export function countForbidden(text: string): number {
  let found = 0;
  for (const { length, sha256 } of FORBIDDEN) {
    for (let i = 0; i + length <= text.length; i++) {
      if (createHash("sha256").update(text.slice(i, i + length)).digest("hex") === sha256) {
        found++;
        break;
      }
    }
  }
  return found;
}
