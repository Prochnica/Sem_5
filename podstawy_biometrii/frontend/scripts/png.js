import { deflateSync } from 'node:zlib'

const tabelaCrc = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
  tabelaCrc[n] = c
}

function crc32(bufor) {
  let c = 0xffffffff
  for (let i = 0; i < bufor.length; i++) c = (tabelaCrc[(c ^ bufor[i]) & 0xff] ^ (c >>> 8)) >>> 0
  return (c ^ 0xffffffff) >>> 0
}

function kawalek(typ, dane) {
  const typBuf = Buffer.from(typ)
  const dlugosc = Buffer.alloc(4)
  dlugosc.writeUInt32BE(dane.length, 0)
  const suma = Buffer.alloc(4)
  suma.writeUInt32BE(crc32(Buffer.concat([typBuf, dane])), 0)
  return Buffer.concat([dlugosc, typBuf, dane, suma])
}

const podpisPng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

function ihdr(szerokosc, wysokosc, typKoloru) {
  const dane = Buffer.alloc(13)
  dane.writeUInt32BE(szerokosc, 0)
  dane.writeUInt32BE(wysokosc, 4)
  dane[8] = 8
  dane[9] = typKoloru
  return dane
}

export function pngSzary(piksele, szerokosc, wysokosc) {
  const surowe = Buffer.alloc((szerokosc + 1) * wysokosc)
  for (let y = 0; y < wysokosc; y++) {
    const wiersz = y * (szerokosc + 1)
    surowe[wiersz] = 0
    for (let x = 0; x < szerokosc; x++) surowe[wiersz + 1 + x] = piksele[y * szerokosc + x]
  }
  const skompresowane = deflateSync(surowe, { level: 1 })
  return Buffer.concat([
    podpisPng,
    kawalek('IHDR', ihdr(szerokosc, wysokosc, 0)),
    kawalek('IDAT', skompresowane),
    kawalek('IEND', Buffer.alloc(0)),
  ])
}
