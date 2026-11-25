// Matches the backend's model pattern. API models carry a provider namespace, such as api:anthropic/claude-sonnet-5-5.
export const modelIdentifier = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/
export const apiModelPrefix = 'api:'
