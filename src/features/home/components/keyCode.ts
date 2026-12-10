/** A key is `IP-XXXX-XXXX-XXXX`: this many characters after the prefix. */
export const KEY_LENGTH = 12

/**
 * What was typed or pasted, as the characters after `IP-`. A leading "IP" is always the prefix, because the
 * characters of a key never include the letter I.
 */
export function keyCharacters(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^IP/, '').slice(0, KEY_LENGTH)
}

export function formatKey(characters: string): string {
  return `IP-${characters.slice(0, 4)}-${characters.slice(4, 8)}-${characters.slice(8, 12)}`
}
