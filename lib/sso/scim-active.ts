/** SCIM clients send booleans or strings: Azure sends "False", which is truthy in JavaScript. */
export function scimBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value
  if (typeof value !== "string") return undefined
  const text = value.trim().toLowerCase()
  return text === "true" ? true : text === "false" ? false : undefined
}

/** The "active" value a SCIM PATCH asks for, or undefined when it doesn't clearly set one. */
export function scimActiveFromPatch(body: unknown): boolean | undefined {
  const patch = (body || {}) as { active?: unknown; Operations?: unknown }
  let active = scimBoolean(patch.active)
  for (const op of Array.isArray(patch.Operations) ? patch.Operations : []) {
    const { path, value } = (op || {}) as { path?: unknown; value?: unknown }
    if (typeof path === "string" && path.toLowerCase() === "active") active = scimBoolean(value) ?? active
    else if (!path && value && typeof value === "object" && "active" in value) active = scimBoolean(value.active) ?? active
  }
  return active
}
