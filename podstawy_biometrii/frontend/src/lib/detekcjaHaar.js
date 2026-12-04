const plikiDetektora = [
  '/detekcja/tracking.js',
  '/detekcja/DisjointSet.js',
  '/detekcja/Math.js',
  '/detekcja/Image.js',
  '/detekcja/ViolaJones.js',
  '/detekcja/face-min.js',
]

const skalaPoczatkowa = 1
const wspolczynnikSkali = 1.25
const krokOkna = 1.5
const gestoscKrawedzi = 0

let obietnicaDetektora = null

function wczytajSkrypt(adres) {
  return new Promise((zakoncz, odrzuc) => {
    const skrypt = document.createElement('script')
    skrypt.src = adres
    skrypt.async = false
    skrypt.onload = () => zakoncz()
    skrypt.onerror = () => odrzuc(new Error('Nie udało się wczytać detektora twarzy.'))
    document.head.appendChild(skrypt)
  })
}

async function wczytajDetektor() {
  for (const adres of plikiDetektora) await wczytajSkrypt(adres)
  const tracking = window.tracking
  if (!tracking?.ViolaJones?.classifiers?.face) {
    throw new Error('Kaskada Haar nie jest dostępna.')
  }
  return tracking
}

export function przygotujDetektor() {
  if (!obietnicaDetektora) {
    obietnicaDetektora = wczytajDetektor().catch((blad) => {
      obietnicaDetektora = null
      throw blad
    })
  }
  return obietnicaDetektora
}

export function wykryjTwarze(tracking, pikseleRgba, szerokosc, wysokosc) {
  const znalezione = tracking.ViolaJones.detect(
    pikseleRgba,
    szerokosc,
    wysokosc,
    skalaPoczatkowa,
    wspolczynnikSkali,
    krokOkna,
    gestoscKrawedzi,
    tracking.ViolaJones.classifiers.face,
  )
  const prostokaty = []
  for (const prostokat of znalezione) {
    const x = Math.max(0, Math.min(szerokosc - 1, prostokat.x))
    const y = Math.max(0, Math.min(wysokosc - 1, prostokat.y))
    const prawa = Math.max(x + 1, Math.min(szerokosc, prostokat.x + prostokat.width))
    const dolna = Math.max(y + 1, Math.min(wysokosc, prostokat.y + prostokat.height))
    prostokaty.push({
      x,
      y,
      szerokosc: prawa - x,
      wysokosc: dolna - y,
      glosy: prostokat.total,
    })
  }
  prostokaty.sort((a, b) => (b.szerokosc * b.wysokosc) - (a.szerokosc * a.wysokosc))
  return prostokaty
}
