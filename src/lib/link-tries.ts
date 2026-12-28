/** What the server says once someone has opened too many wrong links (see link-guesses.ts). */
export const TOO_MANY_TRIES = 'Too many tries. Please try again later.'

/** For a page's loader: tells "too many tries" apart, so the page can say so. */
export async function orTooManyTries<T>(loading: Promise<T>): Promise<{ data: T | null; tooManyTries: boolean }> {
  try {
    return { data: await loading, tooManyTries: false }
  } catch (error) {
    if (error instanceof Error && error.message === TOO_MANY_TRIES) return { data: null, tooManyTries: true }
    throw error
  }
}
