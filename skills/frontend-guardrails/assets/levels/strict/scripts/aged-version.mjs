#!/usr/bin/env node
// Newest stable version of a package that is old enough for pnpm's
// minimumReleaseAge, for one-off CLIs (`pnpm dlx x@<version>`): `@latest` is
// refused when the latest release is younger than the rule.
// Usage: node scripts/aged-version.mjs <package> [days=7]
const [name, days = '7'] = process.argv.slice(2)
if (name === undefined) {
  console.error('usage: node scripts/aged-version.mjs <package> [days]')
  process.exit(2)
}

/** Compares x.y.z versions numerically. */
const bySemverDesc = (a, b) => {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  return pb[0] - pa[0] || pb[1] - pa[1] || pb[2] - pa[2]
}

const res = await fetch(
  `https://registry.npmjs.org/${name.replace('/', '%2F')}`
)
if (!res.ok) {
  console.error(`${name}: registry answered ${res.status}`)
  process.exit(2)
}
const { time } = await res.json()
const cutoff = Date.now() - Number(days) * 86_400_000
const ok = Object.entries(time)
  .filter(([v, at]) => /^\d+\.\d+\.\d+$/.test(v) && Date.parse(at) < cutoff)
  .map(([v]) => v)
  .sort(bySemverDesc)
if (ok.length === 0) {
  console.error(`${name}: no stable release older than ${days} days`)
  process.exit(1)
}
console.log(ok[0])
