#!/usr/bin/env node
// Prints the ref changed-lines checks compare against (origin/<base> or the
// local base branch), or nothing when neither exists yet. Used by git hooks.
import { baseRef } from './lib/base.mjs'

process.stdout.write(baseRef() ?? '')
