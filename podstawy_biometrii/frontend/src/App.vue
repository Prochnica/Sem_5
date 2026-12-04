<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TwarzeWidok from './components/TwarzeWidok.vue'
import { zbudujHistogramJasnosci } from './lib/histogram.js'
import { doSkaliSzarosci } from './lib/grayscale.js'
import { zastosujProgNiblacka } from './lib/niblack.js'
import { progOtsu } from './lib/otsu.js'
import { narysujHistogramJasnosci, namalujObrazBinarny } from './lib/paint.js'
import { zastosujProg } from './lib/threshold.js'
import TraceSkeleton from 'skeleton-tracing-js/dist/trace_skeleton.js'
import { bityObiektu, policzRoznicePikseli, przygotujObiekt, scienianieZhangSuen } from './lib/zhangSuen.js'

const maksymalnaDlugoscKrawedziObrazu = 1600

const metodyBinaryzacji = [
  { id: 'progowa', label: 'Progowa' },
  { id: 'otsu', label: 'Otsu' },
  { id: 'niblack', label: 'Niblack' },
]

const widoki = [
  { id: 'pojedynczy', label: 'Jedna metoda' },
  { id: 'porownanie', label: 'Porównanie' },
  { id: 'szkieletyzacja', label: 'Szkieletyzacja' },
  { id: 'twarze', label: 'Twarze' },
]

const wybranyWidok = ref('pojedynczy')
const wybranaMetoda = ref('progowa')
const progReczny = ref(128)
const rozmiarOknaNiblacka = ref(15)
const wspolczynnikNiblacka = ref(-0.2)
const nazwaWybranegoPliku = ref('')
const komunikatBledu = ref('')
const czyJestObraz = ref(false)
const wyswietlanyProg = ref(null)
const maksymalnaLiczbaIteracji = ref(30)
const numerOgladanejIteracji = ref(0)
const obiektCiemny = ref(true)
const liczbaWykonanychIteracji = ref(0)
const szkieletDoszedlDoKonca = ref(false)
const czasWlasnyMs = ref(null)
const czasBibliotekiMs = ref(null)
const liczbaRoznicZBiblioteka = ref(null)
const czyLiczySzkielet = ref(false)

const elementWyboruPliku = ref(null)
const plotnoWejsciowe = ref(null)
const plotnoWynikowe = ref(null)
const plotnoProgowe = ref(null)
const plotnoOtsu = ref(null)
const plotnoNiblack = ref(null)
const plotnoHistogramu = ref(null)
const plotnoKolorowe = ref(null)
const plotnoBinarneSzkieletu = ref(null)
const plotnoSzkieletu = ref(null)
const plotnoSzkieletKoncowy = ref(null)
const plotnoReferencji = ref(null)

let pikseleWSkaliSzarosci = null
let histogramJasnosci = null
let plotnoZrodla = null
let szerokoscObrazu = 0
let wysokoscObrazu = 0
let identyfikatorKlatkiRenderowania = 0
let klatkiSzkieletu = []
let numerObliczeniaSzkieletu = 0

const etykietaWspolczynnikaNiblacka = computed(() => Number(wspolczynnikNiblacka.value).toFixed(2))

const tytulWidoku = computed(() => {
  if (wybranyWidok.value === 'szkieletyzacja') return 'Szkieletyzacja'
  if (wybranyWidok.value === 'twarze') return 'Rozpoznawanie twarzy'
  return 'Binaryzacja'
})

const opisHistogramu = computed(() => {
  if (!czyJestObraz.value) {
    return 'Rozkład jasności pojawi się po wczytaniu obrazu.'
  }
  if (wybranyWidok.value === 'porownanie') {
    return `Czerwona kreska to próg ręczny (${progReczny.value}). Niebieska to próg Otsu (${wyswietlanyProg.value}). Niblack liczy próg osobno w każdym oknie.`
  }
  if (wybranaMetoda.value === 'niblack') {
    return 'Niblack liczy próg osobno w każdym oknie: średnia + k * odchylenie. Histogram nie ma jednej kreski.'
  }
  if (wybranaMetoda.value === 'otsu') {
    return `Próg Otsu: ${wyswietlanyProg.value}. Piksel jaśniejszy lub równy progowi jest biały.`
  }
  return `Próg: ${progReczny.value}. Piksel jaśniejszy lub równy progowi jest biały.`
})

function otworzWyborPliku() {
  elementWyboruPliku.value?.click()
}

async function poWybraniuPliku(zdarzenie) {
  const wybranyPlik = zdarzenie.target.files?.[0]
  zdarzenie.target.value = ''
  if (!wybranyPlik) return

  komunikatBledu.value = ''
  try {
    const bitmapaObrazu = await utworzBitmapeZPliku(wybranyPlik)
    nazwaWybranegoPliku.value = wybranyPlik.name
    await wczytajBitmapeObrazu(bitmapaObrazu)
    bitmapaObrazu.close()
  }
  catch {
    komunikatBledu.value = 'Nie udało się odczytać tego pliku.'
  }
}

async function utworzBitmapeZPliku(wybranyPlik) {
  try {
    return await createImageBitmap(wybranyPlik, { imageOrientation: 'from-image' })
  }
  catch {
    return await createImageBitmap(wybranyPlik)
  }
}

async function wczytajBitmapeObrazu(bitmapaObrazu) {
  const wspolczynnikPomniejszenia = Math.min(1, maksymalnaDlugoscKrawedziObrazu / Math.max(bitmapaObrazu.width, bitmapaObrazu.height))
  szerokoscObrazu = Math.max(1, Math.round(bitmapaObrazu.width * wspolczynnikPomniejszenia))
  wysokoscObrazu = Math.max(1, Math.round(bitmapaObrazu.height * wspolczynnikPomniejszenia))
  czyJestObraz.value = true
  await nextTick()

  plotnoZrodla = document.createElement('canvas')
  plotnoZrodla.width = szerokoscObrazu
  plotnoZrodla.height = wysokoscObrazu
  const kontekstRysowania = plotnoZrodla.getContext('2d', { willReadFrequently: true })
  kontekstRysowania.imageSmoothingEnabled = true
  kontekstRysowania.imageSmoothingQuality = 'high'
  kontekstRysowania.drawImage(bitmapaObrazu, 0, 0, szerokoscObrazu, wysokoscObrazu)
  pokazWejscieJesliJest()

  pikseleWSkaliSzarosci = doSkaliSzarosci(kontekstRysowania.getImageData(0, 0, szerokoscObrazu, wysokoscObrazu))
  histogramJasnosci = zbudujHistogramJasnosci(pikseleWSkaliSzarosci)
  wyrenderujBinaryzacje()
}

function pokazWejscieJesliJest() {
  const widoczneWejscie = plotnoWejsciowe.value
  if (!widoczneWejscie || !plotnoZrodla) return

  widoczneWejscie.width = plotnoZrodla.width
  widoczneWejscie.height = plotnoZrodla.height
  widoczneWejscie.getContext('2d').drawImage(plotnoZrodla, 0, 0)
}

function progiNaHistogramie() {
  if (wybranyWidok.value === 'porownanie') {
    return [Number(progReczny.value), wyswietlanyProg.value]
  }
  return [wyswietlanyProg.value, null]
}

function narysujHistogramAlboSprobujPonownie() {
  const [pierwszyProg, drugiProg] = progiNaHistogramie()
  if (!narysujHistogramJasnosci(plotnoHistogramu.value, histogramJasnosci, pierwszyProg, drugiProg)) {
    requestAnimationFrame(() => {
      if (!histogramJasnosci || !plotnoHistogramu.value) return
      const [progPoOdswiezeniu, drugiProgPoOdswiezeniu] = progiNaHistogramie()
      narysujHistogramJasnosci(plotnoHistogramu.value, histogramJasnosci, progPoOdswiezeniu, drugiProgPoOdswiezeniu)
    })
  }
}

function namalujNiblacka(plotno) {
  namalujObrazBinarny(
    plotno,
    zastosujProgNiblacka(
      pikseleWSkaliSzarosci,
      szerokoscObrazu,
      wysokoscObrazu,
      Number(rozmiarOknaNiblacka.value),
      Number(wspolczynnikNiblacka.value),
    ),
    szerokoscObrazu,
    wysokoscObrazu,
  )
}

function wyrenderujPorownanie() {
  if (!plotnoProgowe.value || !plotnoOtsu.value || !plotnoNiblack.value) return

  const poziomProguRecznego = Number(progReczny.value)
  const poziomProguOtsu = progOtsu(pikseleWSkaliSzarosci)
  wyswietlanyProg.value = poziomProguOtsu
  namalujObrazBinarny(plotnoProgowe.value, zastosujProg(pikseleWSkaliSzarosci, poziomProguRecznego), szerokoscObrazu, wysokoscObrazu)
  namalujObrazBinarny(plotnoOtsu.value, zastosujProg(pikseleWSkaliSzarosci, poziomProguOtsu), szerokoscObrazu, wysokoscObrazu)
  namalujNiblacka(plotnoNiblack.value)
  narysujHistogramAlboSprobujPonownie()
}

function przygotujPikseleBinarne() {
  if (wybranaMetoda.value === 'otsu') {
    const poziomProgu = progOtsu(pikseleWSkaliSzarosci)
    return { pikseleBinarne: zastosujProg(pikseleWSkaliSzarosci, poziomProgu), poziomProgu }
  }
  if (wybranaMetoda.value === 'niblack') {
    return {
      pikseleBinarne: zastosujProgNiblacka(
        pikseleWSkaliSzarosci,
        szerokoscObrazu,
        wysokoscObrazu,
        Number(rozmiarOknaNiblacka.value),
        Number(wspolczynnikNiblacka.value),
      ),
      poziomProgu: null,
    }
  }
  const poziomProgu = Number(progReczny.value)
  return { pikseleBinarne: zastosujProg(pikseleWSkaliSzarosci, poziomProgu), poziomProgu }
}

function pokazKolorNaPlotnie(plotno) {
  if (!plotno || !plotnoZrodla) return
  plotno.width = plotnoZrodla.width
  plotno.height = plotnoZrodla.height
  plotno.getContext('2d').drawImage(plotnoZrodla, 0, 0)
}

function namalujWybranaKlatkeSzkieletu() {
  if (!plotnoSzkieletu.value || klatkiSzkieletu.length === 0) return
  const numerKlatki = Math.min(Number(numerOgladanejIteracji.value), klatkiSzkieletu.length - 1)
  namalujObrazBinarny(plotnoSzkieletu.value, klatkiSzkieletu[numerKlatki], szerokoscObrazu, wysokoscObrazu)
}

function bityDoObrazu(bity) {
  const obraz = new Uint8Array(bity.length)
  for (let indeks = 0; indeks < bity.length; indeks++) {
    obraz[indeks] = bity[indeks] ? 255 : 0
  }
  return obraz
}

async function przeliczSzkielet(pikseleBinarne) {
  const numerTegoObliczenia = ++numerObliczeniaSzkieletu
  czyLiczySzkielet.value = true
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  if (numerTegoObliczenia !== numerObliczeniaSzkieletu) return

  const pikseleObiektu = przygotujObiekt(pikseleBinarne, obiektCiemny.value)
  const wynik = scienianieZhangSuen(
    pikseleObiektu,
    szerokoscObrazu,
    wysokoscObrazu,
    Number(maksymalnaLiczbaIteracji.value),
  )
  if (numerTegoObliczenia !== numerObliczeniaSzkieletu) return

  klatkiSzkieletu = wynik.klatki
  liczbaWykonanychIteracji.value = wynik.liczbaIteracji
  szkieletDoszedlDoKonca.value = wynik.doszloDoKonca
  czasWlasnyMs.value = Math.round(wynik.czasMs)
  if (numerOgladanejIteracji.value > wynik.liczbaIteracji) {
    numerOgladanejIteracji.value = wynik.liczbaIteracji
  }

  const bityBiblioteki = bityObiektu(pikseleObiektu)
  const poczatekBiblioteki = performance.now()
  TraceSkeleton.thinningZS(bityBiblioteki, szerokoscObrazu, wysokoscObrazu)
  czasBibliotekiMs.value = Math.round(performance.now() - poczatekBiblioteki)
  liczbaRoznicZBiblioteka.value = policzRoznicePikseli(wynik.klatki[wynik.klatki.length - 1], bityBiblioteki)

  namalujWybranaKlatkeSzkieletu()
  if (plotnoSzkieletKoncowy.value) {
    namalujObrazBinarny(plotnoSzkieletKoncowy.value, wynik.klatki[wynik.klatki.length - 1], szerokoscObrazu, wysokoscObrazu)
  }
  if (plotnoReferencji.value) {
    namalujObrazBinarny(plotnoReferencji.value, bityDoObrazu(bityBiblioteki), szerokoscObrazu, wysokoscObrazu)
  }
  czyLiczySzkielet.value = false
}

function wyrenderujSzkieletyzacje() {
  if (!plotnoKolorowe.value || !plotnoBinarneSzkieletu.value) return

  pokazKolorNaPlotnie(plotnoKolorowe.value)
  const { pikseleBinarne, poziomProgu } = przygotujPikseleBinarne()
  wyswietlanyProg.value = poziomProgu
  namalujObrazBinarny(plotnoBinarneSzkieletu.value, pikseleBinarne, szerokoscObrazu, wysokoscObrazu)
  przeliczSzkielet(pikseleBinarne)
}

function wyrenderujBinaryzacje() {
  if (!pikseleWSkaliSzarosci || !histogramJasnosci) return

  if (wybranyWidok.value === 'szkieletyzacja') {
    wyrenderujSzkieletyzacje()
    return
  }

  if (!plotnoHistogramu.value) return

  if (wybranyWidok.value === 'porownanie') {
    wyrenderujPorownanie()
    return
  }

  if (!plotnoWynikowe.value) return

  pokazWejscieJesliJest()

  const { pikseleBinarne, poziomProgu } = przygotujPikseleBinarne()
  wyswietlanyProg.value = poziomProgu
  namalujObrazBinarny(plotnoWynikowe.value, pikseleBinarne, szerokoscObrazu, wysokoscObrazu)
  narysujHistogramAlboSprobujPonownie()
}

function zaplanujRenderBinaryzacji() {
  if (!pikseleWSkaliSzarosci) return
  cancelAnimationFrame(identyfikatorKlatkiRenderowania)
  identyfikatorKlatkiRenderowania = requestAnimationFrame(wyrenderujBinaryzacje)
}

function zapiszPlotnoJakoPng(plotno, nazwaPliku) {
  if (!plotno || !czyJestObraz.value) return

  plotno.toBlob((blobPng) => {
    if (!blobPng) return
    const adresPobrania = URL.createObjectURL(blobPng)
    const linkPobrania = document.createElement('a')
    linkPobrania.href = adresPobrania
    linkPobrania.download = nazwaPliku
    linkPobrania.click()
    URL.revokeObjectURL(adresPobrania)
  }, 'image/png')
}

function przerysujHistogramPoZmianieRozmiaru() {
  if (!histogramJasnosci || !plotnoHistogramu.value) return
  const [pierwszyProg, drugiProg] = progiNaHistogramie()
  narysujHistogramJasnosci(plotnoHistogramu.value, histogramJasnosci, pierwszyProg, drugiProg)
}

function zapiszWynikJakoPng() {
  if (wybranyWidok.value === 'szkieletyzacja') {
    zapiszPlotnoJakoPng(plotnoSzkieletu.value, 'szkielet.png')
    return
  }
  zapiszPlotnoJakoPng(plotnoWynikowe.value, 'wynik.png')
}

watch(numerOgladanejIteracji, namalujWybranaKlatkeSzkieletu)
watch([wybranyWidok, wybranaMetoda, progReczny, rozmiarOknaNiblacka, wspolczynnikNiblacka, maksymalnaLiczbaIteracji, obiektCiemny], zaplanujRenderBinaryzacji)

onMounted(() => {
  window.addEventListener('resize', przerysujHistogramPoZmianieRozmiaru)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', przerysujHistogramPoZmianieRozmiaru)
  cancelAnimationFrame(identyfikatorKlatkiRenderowania)
})
</script>

<template>
  <div class="min-h-screen bg-neutral-100 text-neutral-900">
    <main class="mx-auto max-w-6xl px-4 py-6">
      <h1 class="text-2xl">
        Podstawy biometrii
      </h1>
      <p class="mt-1 text-neutral-600">
        {{ tytulWidoku }}
      </p>

      <section class="mt-6 border border-neutral-300 bg-white p-4">
        <div v-if="wybranyWidok !== 'twarze'" class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="border border-neutral-400 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50"
            @click="otworzWyborPliku"
          >
            Wczytaj obraz
          </button>
          <button
            v-if="wybranyWidok === 'pojedynczy' || wybranyWidok === 'szkieletyzacja'"
            type="button"
            class="border border-neutral-400 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="!czyJestObraz"
            @click="zapiszWynikJakoPng"
          >
            {{ wybranyWidok === 'szkieletyzacja' ? 'Zapisz szkielet PNG' : 'Zapisz PNG' }}
          </button>
          <span v-if="nazwaWybranegoPliku" class="w-full text-sm text-neutral-600">{{ nazwaWybranegoPliku }}</span>
          <span v-if="komunikatBledu" class="text-sm text-red-700">{{ komunikatBledu }}</span>
          <input
            ref="elementWyboruPliku"
            class="hidden"
            type="file"
            accept="image/*"
            @change="poWybraniuPliku"
          >
        </div>

        <div class="mt-4 flex flex-wrap gap-2">
          <button
            v-for="widok in widoki"
            :key="widok.id"
            type="button"
            class="border px-3 py-1.5 text-sm"
            :class="wybranyWidok === widok.id ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-400 bg-white hover:bg-neutral-50'"
            @click="wybranyWidok = widok.id"
          >
            {{ widok.label }}
          </button>
        </div>

        <fieldset v-if="wybranyWidok === 'pojedynczy' || wybranyWidok === 'szkieletyzacja'" class="mt-4" :disabled="!czyJestObraz">
          <legend class="text-sm">
            Metoda
          </legend>
          <div class="mt-2 flex flex-wrap gap-4">
            <label v-for="metodaBinaryzacji in metodyBinaryzacji" :key="metodaBinaryzacji.id" class="flex items-center gap-2 text-sm">
              <input v-model="wybranaMetoda" type="radio" name="method" :value="metodaBinaryzacji.id">
              {{ metodaBinaryzacji.label }}
            </label>
          </div>
        </fieldset>

        <div v-if="wybranyWidok === 'porownanie'" class="mt-4 flex flex-col gap-3">
          <label class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
            <span class="w-36">Próg: {{ progReczny }}</span>
            <input
              v-model.number="progReczny"
              class="w-full disabled:opacity-50"
              type="range"
              min="0"
              max="255"
              step="1"
              :disabled="!czyJestObraz"
            >
          </label>
          <p class="text-sm">
            Wyliczony próg Otsu: {{ czyJestObraz ? wyswietlanyProg : 'po wczytaniu obrazu' }}
          </p>
          <label class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
            <span class="w-36">Okno: {{ rozmiarOknaNiblacka }} px</span>
            <input
              v-model.number="rozmiarOknaNiblacka"
              class="w-full disabled:opacity-50"
              type="range"
              min="3"
              max="51"
              step="2"
              :disabled="!czyJestObraz"
            >
          </label>
          <label class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
            <span class="w-36">k: {{ etykietaWspolczynnikaNiblacka }}</span>
            <input
              v-model.number="wspolczynnikNiblacka"
              class="w-full disabled:opacity-50"
              type="range"
              min="-1"
              max="1"
              step="0.05"
              :disabled="!czyJestObraz"
            >
          </label>
        </div>

        <div v-else-if="wybranyWidok === 'pojedynczy' || wybranyWidok === 'szkieletyzacja'" class="mt-4">
          <label v-if="wybranaMetoda === 'progowa'" class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
            <span class="w-36">Próg: {{ progReczny }}</span>
            <input
              v-model.number="progReczny"
              class="w-full disabled:opacity-50"
              type="range"
              min="0"
              max="255"
              step="1"
              :disabled="!czyJestObraz"
            >
          </label>

          <p v-else-if="wybranaMetoda === 'otsu'" class="text-sm">
            Wyliczony próg: {{ wyswietlanyProg ?? 'po wczytaniu obrazu' }}
          </p>

          <div v-else class="flex flex-col gap-3">
            <label class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
              <span class="w-36">Okno: {{ rozmiarOknaNiblacka }} px</span>
              <input
                v-model.number="rozmiarOknaNiblacka"
                class="w-full disabled:opacity-50"
                type="range"
                min="3"
                max="51"
                step="2"
                :disabled="!czyJestObraz"
              >
            </label>
            <label class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
              <span class="w-36">k: {{ etykietaWspolczynnikaNiblacka }}</span>
              <input
                v-model.number="wspolczynnikNiblacka"
                class="w-full disabled:opacity-50"
                type="range"
                min="-1"
                max="1"
                step="0.05"
                :disabled="!czyJestObraz"
              >
            </label>
          </div>
        </div>

        <div v-if="wybranyWidok === 'szkieletyzacja'" class="mt-4 flex flex-col gap-3 border-t border-neutral-200 pt-4">
          <label class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
            <span class="w-52">Maks. iteracji: {{ maksymalnaLiczbaIteracji }}</span>
            <input
              v-model.number="maksymalnaLiczbaIteracji"
              class="w-full disabled:opacity-50"
              type="range"
              min="1"
              max="60"
              step="1"
              :disabled="!czyJestObraz || czyLiczySzkielet"
            >
          </label>
          <label class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
            <span class="w-52">Iteracja: {{ numerOgladanejIteracji }}</span>
            <input
              v-model.number="numerOgladanejIteracji"
              class="w-full disabled:opacity-50"
              type="range"
              min="0"
              :max="liczbaWykonanychIteracji"
              step="1"
              :disabled="!czyJestObraz || czyLiczySzkielet"
            >
          </label>
          <fieldset class="flex flex-wrap gap-4" :disabled="!czyJestObraz || czyLiczySzkielet">
            <legend class="text-sm">Obiekt do ścieniania</legend>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="obiektCiemny" type="radio" :value="true">
              Ciemne piksele
            </label>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="obiektCiemny" type="radio" :value="false">
              Jasne piksele
            </label>
          </fieldset>
          <p class="text-sm text-neutral-600">
            <template v-if="!czyJestObraz">Szkielet pojawi się po wczytaniu obrazu.</template>
            <template v-else-if="czyLiczySzkielet">Liczenie szkieletu...</template>
            <template v-else>
              Iteracje: {{ liczbaWykonanychIteracji }}{{ szkieletDoszedlDoKonca ? ', algorytm stanął' : ', ucięte limitem' }}.
              Czas własny: {{ czasWlasnyMs }} ms. Czas biblioteki: {{ czasBibliotekiMs }} ms.
            </template>
          </p>
        </div>

        <TwarzeWidok v-show="wybranyWidok === 'twarze'" />
      </section>

      <section v-if="wybranyWidok === 'porownanie'" class="mt-6 grid gap-4 md:grid-cols-3">
        <figure>
          <figcaption class="mb-1 text-sm">
            Progowa<span v-if="czyJestObraz">, próg {{ progReczny }}</span>
          </figcaption>
          <div class="border border-neutral-300 bg-white">
            <canvas v-show="czyJestObraz" ref="plotnoProgowe" class="block h-auto w-full" />
            <div v-if="!czyJestObraz" class="flex min-h-64 items-center justify-center px-4 text-center text-sm text-neutral-500">
              Tu pojawi się próg ręczny
            </div>
          </div>
        </figure>

        <figure>
          <figcaption class="mb-1 text-sm">
            Otsu<span v-if="czyJestObraz">, próg {{ wyswietlanyProg }}</span>
          </figcaption>
          <div class="border border-neutral-300 bg-white">
            <canvas v-show="czyJestObraz" ref="plotnoOtsu" class="block h-auto w-full" />
            <div v-if="!czyJestObraz" class="flex min-h-64 items-center justify-center px-4 text-center text-sm text-neutral-500">
              Tu pojawi się próg Otsu
            </div>
          </div>
        </figure>

        <figure>
          <figcaption class="mb-1 text-sm">
            Niblack<span v-if="czyJestObraz">, okno {{ rozmiarOknaNiblacka }} px, k {{ etykietaWspolczynnikaNiblacka }}</span>
          </figcaption>
          <div class="border border-neutral-300 bg-white">
            <canvas v-show="czyJestObraz" ref="plotnoNiblack" class="block h-auto w-full" />
            <div v-if="!czyJestObraz" class="flex min-h-64 items-center justify-center px-4 text-center text-sm text-neutral-500">
              Tu pojawi się próg Niblacka
            </div>
          </div>
        </figure>
      </section>

      <section v-else-if="wybranyWidok === 'szkieletyzacja'" class="mt-6">
        <div class="grid gap-4 md:grid-cols-3">
          <figure>
            <figcaption class="mb-1 text-sm">Kolor</figcaption>
            <div class="border border-neutral-300 bg-white">
              <canvas v-show="czyJestObraz" ref="plotnoKolorowe" class="block h-auto w-full" />
              <div v-if="!czyJestObraz" class="flex min-h-48 items-center justify-center px-4 text-center text-sm text-neutral-500">
                Obraz kolorowy
              </div>
            </div>
          </figure>
          <figure>
            <figcaption class="mb-1 text-sm">Binaryzacja</figcaption>
            <div class="border border-neutral-300 bg-white">
              <canvas v-show="czyJestObraz" ref="plotnoBinarneSzkieletu" class="block h-auto w-full" />
              <div v-if="!czyJestObraz" class="flex min-h-48 items-center justify-center px-4 text-center text-sm text-neutral-500">
                Wynik modułu 1
              </div>
            </div>
          </figure>
          <figure>
            <figcaption class="mb-1 text-sm">Szkielet, iteracja {{ numerOgladanejIteracji }}</figcaption>
            <div class="border border-neutral-300 bg-white">
              <canvas v-show="czyJestObraz" ref="plotnoSzkieletu" class="block h-auto w-full" />
              <div v-if="!czyJestObraz" class="flex min-h-48 items-center justify-center px-4 text-center text-sm text-neutral-500">
                Wybrana iteracja
              </div>
            </div>
          </figure>
        </div>

        <div class="mt-4 grid gap-4 md:grid-cols-2">
          <figure>
            <figcaption class="mb-1 text-sm">Własny wynik, ostatnia iteracja</figcaption>
            <div class="border border-neutral-300 bg-white">
              <canvas v-show="czyJestObraz" ref="plotnoSzkieletKoncowy" class="block h-auto w-full" />
              <div v-if="!czyJestObraz" class="flex min-h-48 items-center justify-center px-4 text-center text-sm text-neutral-500">
                Koniec ścieniania
              </div>
            </div>
          </figure>
          <figure>
            <figcaption class="mb-1 text-sm">skeleton-tracing-js, thinningZS</figcaption>
            <div class="border border-neutral-300 bg-white">
              <canvas v-show="czyJestObraz" ref="plotnoReferencji" class="block h-auto w-full" />
              <div v-if="!czyJestObraz" class="flex min-h-48 items-center justify-center px-4 text-center text-sm text-neutral-500">
                Wynik biblioteki
              </div>
            </div>
          </figure>
        </div>
        <p v-if="czyJestObraz && liczbaRoznicZBiblioteka !== null" class="mt-2 text-sm text-neutral-600">
          Różnych pikseli: {{ liczbaRoznicZBiblioteka }}.
          <template v-if="!szkieletDoszedlDoKonca">
            Limit iteracji uciął liczenie, więc część różnicy to niedokończone ścienianie. Biblioteka zawsze dochodzi do końca.
          </template>
        </p>
      </section>

      <section v-else-if="wybranyWidok === 'pojedynczy'" class="mt-6 grid gap-4 md:grid-cols-2">
        <figure>
          <figcaption class="mb-1 text-sm">
            Wejście
          </figcaption>
          <div class="border border-neutral-300 bg-white">
            <canvas v-show="czyJestObraz" ref="plotnoWejsciowe" class="block h-auto w-full" />
            <div v-if="!czyJestObraz" class="flex min-h-64 items-center justify-center px-4 text-center text-sm text-neutral-500">
              Tu pojawi się obraz wejściowy
            </div>
          </div>
        </figure>

        <figure>
          <figcaption class="mb-1 text-sm">
            Wynik
          </figcaption>
          <div class="border border-neutral-300 bg-white">
            <canvas v-show="czyJestObraz" ref="plotnoWynikowe" class="block h-auto w-full" />
            <div v-if="!czyJestObraz" class="flex min-h-64 items-center justify-center px-4 text-center text-sm text-neutral-500">
              Tu pojawi się obraz po binaryzacji
            </div>
          </div>
        </figure>
      </section>

      <section v-if="wybranyWidok === 'pojedynczy' || wybranyWidok === 'porownanie'" class="mt-6">
        <h2 class="mb-1 text-sm">
          Histogram skali szarości
        </h2>
        <div class="border border-neutral-300 bg-white">
          <canvas v-show="czyJestObraz" ref="plotnoHistogramu" class="block h-40 w-full" />
          <div v-if="!czyJestObraz" class="flex h-40 items-center justify-center px-4 text-center text-sm text-neutral-500">
            Histogram pojawi się po wczytaniu obrazu
          </div>
        </div>
        <p class="mt-2 text-sm text-neutral-600">
          {{ opisHistogramu }}
        </p>
      </section>

      <p v-if="wybranyWidok !== 'twarze'" class="mt-6 text-sm text-neutral-500">
        Skala szarości: 0.299 R + 0.587 G + 0.114 B.
      </p>
    </main>
  </div>
</template>
