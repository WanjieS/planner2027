let holds = 0;
/** True while BLOOM has itself opened a picker or share sheet, which the phone reports as leaving the app. */
export const lockHeld = () => holds > 0;
export async function keepOpen<T>(job: () => Promise<T>): Promise<T> {
  holds++;
  try {
    return await job();
  } finally {
    // The return to the foreground is reported slightly after the picker answers.
    setTimeout(() => holds--, 1000);
  }
}
