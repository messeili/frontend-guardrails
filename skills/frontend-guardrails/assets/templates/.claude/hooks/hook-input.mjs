/** Read and parse the JSON a Claude Code hook receives on stdin. */
export async function readHookInput() {
  let data = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) data += chunk
  try {
    return JSON.parse(data)
  } catch {
    return null
  }
}
