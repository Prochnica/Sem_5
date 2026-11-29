<script setup>
import { onMounted, ref } from 'vue'
import CatalogPager from '../components/CatalogPager.vue'
import ProductPhoto from '../components/ProductPhoto.vue'
import { api, apiForm } from '../lib/api.js'
import { useCatalogStore } from '../stores/catalog.js'

const catalog = useCatalogStore()

const categoryName = ref('')
const categoryError = ref('')
const categoryNotice = ref('')
const categorySubmitting = ref(false)

const productName = ref('')
const productDescription = ref('')
const productPrice = ref('')
const productStock = ref('1')
const productCategoryId = ref('')
const productPrompt = ref('')
const productError = ref('')
const productNotice = ref('')
const productSubmitting = ref(false)

const page = ref(1)
const pageCount = ref(0)
const rows = ref([])
const listError = ref('')
const listLoading = ref(false)

function centsFromZloty(text) {
  const normalized = text.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null
  }
  const [whole, fraction = ''] = normalized.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

function zlotyFromCents(cents) {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`
}

function messageFrom(cause, fallback) {
  return cause instanceof Error ? cause.message : fallback
}

async function loadPage(nextPage = page.value) {
  listLoading.value = true
  listError.value = ''
  try {
    const result = await catalog.loadProductList({ page: nextPage })
    rows.value = result.products.map((product) => ({
      ...product,
      priceText: zlotyFromCents(product.priceCents),
      stockText: String(product.stock),
      notice: '',
      error: '',
      file: null,
    }))
    page.value = result.page
    pageCount.value = result.pageCount
  } catch (cause) {
    listError.value = messageFrom(cause, 'Nie udało się wczytać produktów.')
  } finally {
    listLoading.value = false
  }
}

onMounted(async () => {
  if (!catalog.loaded) {
    await catalog.loadCatalog()
  }
  if (catalog.categories[0]) {
    productCategoryId.value = String(catalog.categories[0].id)
  }
  await loadPage(1)
})

async function onCreateCategory() {
  categoryError.value = ''
  categoryNotice.value = ''
  categorySubmitting.value = true
  try {
    const created = await api('/api/categories', {
      method: 'POST',
      body: { name: categoryName.value },
    })
    await catalog.loadCatalog()
    categoryName.value = ''
    categoryNotice.value = `Dodano kategorię ${created.name}.`
    if (!productCategoryId.value) {
      productCategoryId.value = String(created.id)
    }
  } catch (cause) {
    categoryError.value = messageFrom(cause, 'Nie udało się dodać kategorii.')
  } finally {
    categorySubmitting.value = false
  }
}

async function onCreateProduct() {
  productError.value = ''
  productNotice.value = ''
  const priceCents = centsFromZloty(productPrice.value)
  const stock = Number(productStock.value)
  if (priceCents === null || !Number.isInteger(stock) || stock < 0) {
    productError.value = 'Podaj cenę w złotych, na przykład 12,90, i stan od zera.'
    return
  }
  if (!productCategoryId.value) {
    productError.value = 'Najpierw dodaj kategorię.'
    return
  }

  productSubmitting.value = true
  try {
    const created = await api('/api/products', {
      method: 'POST',
      body: {
        name: productName.value,
        description: productDescription.value,
        price_cents: priceCents,
        stock,
        category_id: Number(productCategoryId.value),
        image_prompt: productPrompt.value,
      },
    })
    productName.value = ''
    productDescription.value = ''
    productPrice.value = ''
    productStock.value = '1'
    productPrompt.value = ''
    productNotice.value = `Dodano ${created.name}. Zdjęcie bierze się z opisu przedmiotu, dopóki nie wgrasz pliku.`
    await loadPage(1)
    if (pageCount.value > 1) {
      await loadPage(pageCount.value)
    }
  } catch (cause) {
    productError.value = messageFrom(cause, 'Nie udało się dodać produktu.')
  } finally {
    productSubmitting.value = false
  }
}

async function onSaveOffer(row) {
  row.error = ''
  row.notice = ''
  const priceCents = centsFromZloty(row.priceText)
  const stock = Number(row.stockText)
  if (priceCents === null || !Number.isInteger(stock) || stock < 0) {
    row.error = 'Podaj cenę w złotych i stan od zera.'
    return
  }
  try {
    const updated = await api(`/api/products/${row.id}`, {
      method: 'PATCH',
      body: { price_cents: priceCents, stock },
    })
    row.priceCents = updated.price_cents
    row.stock = updated.stock
    row.priceText = zlotyFromCents(updated.price_cents)
    row.stockText = String(updated.stock)
    await catalog.loadProductById(row.id)
    row.notice = 'Zapisano cenę i stan.'
  } catch (cause) {
    row.error = messageFrom(cause, 'Nie udało się zapisać.')
  }
}

async function onUpload(row) {
  row.error = ''
  row.notice = ''
  if (!row.file) {
    row.error = 'Wybierz plik JPEG, PNG albo WebP.'
    return
  }
  const formData = new FormData()
  formData.append('image', row.file)
  try {
    const updated = await apiForm(`/api/products/${row.id}/image`, formData)
    row.imageUrl = updated.image_url
    row.file = null
    row.notice = 'Wgrane zdjęcie zastąpiło obrazek z opisu.'
  } catch (cause) {
    row.error = messageFrom(cause, 'Nie udało się wgrać zdjęcia.')
  }
}

async function onRemoveImage(row) {
  row.error = ''
  row.notice = ''
  try {
    const updated = await api(`/api/products/${row.id}/image`, { method: 'DELETE' })
    row.imageUrl = updated.image_url
    row.notice = 'Przywrócono obrazek z opisu przedmiotu.'
  } catch (cause) {
    row.error = messageFrom(cause, 'Nie udało się usunąć zdjęcia.')
  }
}

function onFile(row, event) {
  row.file = event.target.files?.[0] ?? null
}
</script>

<template>
  <section class="grid gap-10">
    <h1 class="font-display text-4xl tracking-tight">Panel</h1>

    <form class="border border-line bg-card p-6" @submit.prevent="onCreateCategory">
      <h2 class="text-2xl">Nowa kategoria</h2>
      <label class="mt-4 block text-sm font-semibold" for="category-name">Nazwa</label>
      <input id="category-name" v-model="categoryName" required class="mt-1 w-full border border-line bg-paper px-3 py-2" />
      <p v-if="categoryError" class="mt-3 text-sm text-danger" role="alert">{{ categoryError }}</p>
      <p v-if="categoryNotice" class="mt-3 text-sm" role="status">{{ categoryNotice }}</p>
      <button type="submit" class="mt-6 bg-copper px-4 py-2 font-semibold text-paper hover:bg-copper-dark" :disabled="categorySubmitting">
        Dodaj kategorię
      </button>
    </form>

    <form class="border border-line bg-card p-6" @submit.prevent="onCreateProduct">
      <h2 class="text-2xl">Nowy produkt</h2>
      <label class="mt-4 block text-sm font-semibold" for="product-name">Nazwa</label>
      <input id="product-name" v-model="productName" required class="mt-1 w-full border border-line bg-paper px-3 py-2" />

      <label class="mt-4 block text-sm font-semibold" for="product-description">Opis</label>
      <textarea id="product-description" v-model="productDescription" required rows="3" class="mt-1 w-full border border-line bg-paper px-3 py-2"></textarea>

      <div class="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label class="block text-sm font-semibold" for="product-price">Cena (zł)</label>
          <input id="product-price" v-model="productPrice" inputmode="decimal" required placeholder="12,90" class="mt-1 w-full border border-line bg-paper px-3 py-2" />
        </div>
        <div>
          <label class="block text-sm font-semibold" for="product-stock">Stan</label>
          <input id="product-stock" v-model="productStock" inputmode="numeric" required class="mt-1 w-full border border-line bg-paper px-3 py-2" />
        </div>
      </div>

      <label class="mt-4 block text-sm font-semibold" for="product-category">Kategoria</label>
      <select id="product-category" v-model="productCategoryId" required class="mt-1 w-full border border-line bg-paper px-3 py-2">
        <option v-for="category in catalog.categories" :key="category.id" :value="String(category.id)">
          {{ category.name }}
        </option>
      </select>

      <label class="mt-4 block text-sm font-semibold" for="product-prompt">Co ma być na zdjęciu</label>
      <input id="product-prompt" v-model="productPrompt" placeholder="enamel kettle" class="mt-1 w-full border border-line bg-paper px-3 py-2" />
      <p class="mt-2 text-sm text-muted">Krótko po angielsku, żeby zdjęcie pokazało ten przedmiot. Czajnik: enamel kettle. Puste pole bierze nazwę produktu.</p>

      <p v-if="productError" class="mt-3 text-sm text-danger" role="alert">{{ productError }}</p>
      <p v-if="productNotice" class="mt-3 text-sm" role="status">{{ productNotice }}</p>
      <button type="submit" class="mt-6 bg-copper px-4 py-2 font-semibold text-paper hover:bg-copper-dark" :disabled="productSubmitting">
        Dodaj produkt
      </button>
    </form>

    <section>
      <h2 class="text-2xl">Cena, stan i zdjęcie</h2>
      <p v-if="listLoading" class="mt-4 text-muted">Wczytywanie...</p>
      <p v-else-if="listError" class="mt-4 text-sm text-danger" role="alert">{{ listError }}</p>
      <ul v-else class="mt-4 grid gap-4">
        <li v-for="row in rows" :key="row.id" class="grid gap-4 border border-line bg-card p-4 md:grid-cols-[8rem_minmax(0,1fr)]">
          <ProductPhoto
            :src="row.imageUrl"
            :alt="row.name"
            :fallback="row.name.slice(0, 1)"
            background-color="#241c16"
          />
          <div>
            <h3 class="text-xl">{{ row.name }}</h3>
            <div class="mt-3 grid gap-3 sm:grid-cols-2">
              <label class="block text-sm font-semibold">
                Cena (zł)
                <input v-model="row.priceText" class="mt-1 w-full border border-line bg-paper px-3 py-2 font-normal" />
              </label>
              <label class="block text-sm font-semibold">
                Stan
                <input v-model="row.stockText" inputmode="numeric" class="mt-1 w-full border border-line bg-paper px-3 py-2 font-normal" />
              </label>
            </div>
            <label class="mt-3 block text-sm font-semibold">
              Wgraj zdjęcie zamiast obrazka z opisu
              <input type="file" accept="image/jpeg,image/png,image/webp" class="mt-1 block font-normal" @change="onFile(row, $event)" />
            </label>
            <div class="mt-3 flex flex-wrap gap-2">
              <button type="button" class="bg-copper px-3 py-2 text-sm font-semibold text-paper hover:bg-copper-dark" @click="onSaveOffer(row)">
                Zapisz cenę i stan
              </button>
              <button type="button" class="border border-line bg-paper px-3 py-2 text-sm font-semibold" @click="onUpload(row)">
                Wgraj zdjęcie
              </button>
              <button
                v-if="row.imageUrl.startsWith('/api/media/')"
                type="button"
                class="border border-line bg-paper px-3 py-2 text-sm font-semibold"
                @click="onRemoveImage(row)"
              >
                Przywróć obrazek z opisu
              </button>
            </div>
            <p v-if="row.error" class="mt-3 text-sm text-danger" role="alert">{{ row.error }}</p>
            <p v-if="row.notice" class="mt-3 text-sm" role="status">{{ row.notice }}</p>
          </div>
        </li>
      </ul>
      <CatalogPager :page="page" :page-count="pageCount" @go="loadPage" />
    </section>
  </section>
</template>
