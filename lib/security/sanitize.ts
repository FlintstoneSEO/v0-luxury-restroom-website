// Allow natural language and multiline messages, never control bytes in headers.
export function cleanText(value: string, multiline: boolean) {
  return !Array.from(value).some(char => {
    const code = char.charCodeAt(0)
    if (multiline && '\t\n\r'.includes(char)) return false
    return code < 32 || (code >= 127 && code <= 159) || code === 8232 || code === 8233
  })
}
