const polishLetters = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
}

export function slugFromName(name) {
  const base = name
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (letter) => polishLetters[letter])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)

  return base || 'pozycja'
}

export function uniqueSlug(base, isTaken) {
  if (!isTaken(base)) {
    return base
  }

  let suffix = 2
  while (isTaken(`${base}-${suffix}`)) {
    suffix += 1
  }

  return `${base}-${suffix}`
}
