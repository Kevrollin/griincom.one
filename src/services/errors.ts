/** Raised when user input fails validation. `fields` maps field names to messages. */
export class ValidationError extends Error {
  fields: Record<string, string>
  constructor(message: string, fields: Record<string, string> = {}) {
    super(message)
    this.name = 'ValidationError'
    this.fields = fields
  }
}

/** Raised when an action would break a business rule (e.g. over-consuming stock). */
export class BusinessRuleError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BusinessRuleError'
  }
}

export class PermissionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PermissionError'
  }
}

export interface PossibleDuplicate {
  personId: string
  reason: 'phone' | 'name'
  score: number
}

/** Raised when a person being registered probably already exists. */
export class DuplicatePersonError extends Error {
  matches: PossibleDuplicate[]
  constructor(matches: PossibleDuplicate[]) {
    super('This person may already be registered. Use the existing record or confirm they are a different person.')
    this.name = 'DuplicatePersonError'
    this.matches = matches
  }
}

/** Throws a ValidationError if any field has a message. */
export function assertValid(fields: Record<string, string | undefined | false>, message = 'Please check the highlighted fields.') {
  const errs: Record<string, string> = {}
  for (const [k, v] of Object.entries(fields)) if (v) errs[k] = v
  if (Object.keys(errs).length) throw new ValidationError(message, errs)
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  return 'Something went wrong. Please try again.'
}
