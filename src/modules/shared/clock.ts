export interface Clock {
  now(): Date
}

export const systemClock: Clock = {
  now: () => new Date(),
}

export function fixedClock(value: Date): Clock {
  const timestamp = value.getTime()
  return { now: () => new Date(timestamp) }
}
