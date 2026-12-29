import fs from 'node:fs'
console.log(
  'admin@bidora.local / seller@bidora.local • initial password only (ignore if changed):',
  fs.readFileSync((process.env.DATA_DIR || '.local') + '/password', 'utf8'),
)
