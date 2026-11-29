import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import bcrypt from 'bcryptjs'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { closeDatabase, initDatabase } from '../src/db/client.js'
import { findUserByEmail } from '../src/repositories/userRepository.js'

const dbPath = path.join(os.tmpdir(), `emarket-api-${process.pid}.sqlite`)
const uploadsPath = path.join(os.tmpdir(), `emarket-uploads-${process.pid}`)

process.env.UPLOADS_DIR = uploadsPath
fs.rmSync(dbPath, { force: true })
fs.rmSync(uploadsPath, { recursive: true, force: true })
initDatabase(dbPath)

const app = createApp()

const delivery = {
  recipient_name: 'Jan Test',
  address_line: 'Polna 1',
  postal_code: '00-001',
  city: 'Warszawa',
}

let sequence = 0

function nextEmail() {
  sequence += 1
  return `klient${sequence}@wp.pl`
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` }
}

async function registerAccount() {
  const email = nextEmail()
  const response = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Anna Testowa', email, password: 'test1234' })

  assert.equal(response.status, 201)
  return { email, token: response.body.token, user: response.body.user }
}

async function productBySlug(slug) {
  const response = await request(app).get(`/api/products/${slug}`)
  assert.equal(response.status, 200)
  return response.body
}

after(() => {
  closeDatabase()
  fs.rmSync(dbPath, { force: true })
  fs.rmSync(uploadsPath, { recursive: true, force: true })
})

describe('health', () => {
  it('zwraca ok', async () => {
    const response = await request(app).get('/api/health')

    assert.equal(response.status, 200)
    assert.deepEqual(response.body, { ok: true })
  })
})

describe('rejestracja i logowanie', () => {
  it('zapisuje hasło jako hash i zwraca token', async () => {
    const email = nextEmail()
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Anna Testowa', email, password: 'test1234' })

    assert.equal(response.status, 201)
    assert.equal(typeof response.body.token, 'string')
    assert.equal(response.body.user.email, email)
    assert.equal(response.body.user.password_hash, undefined)

    const stored = findUserByEmail(email)
    assert.notEqual(stored.password_hash, 'test1234')
    assert.equal(bcrypt.compareSync('test1234', stored.password_hash), true)
  })

  it('odrzuca zajęty email', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Jan Kowalski', email: 'test1234@wp.pl', password: 'test1234' })

    assert.equal(response.status, 409)
    assert.equal(response.body.error, 'conflict')
  })

  it('odrzuca za krótkie hasło', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Anna Testowa', email: nextEmail(), password: 'krot' })

    assert.equal(response.status, 400)
    assert.equal(response.body.error, 'validation')
  })

  it('loguje konto z seeda', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test1234@wp.pl', password: 'test1234' })

    assert.equal(response.status, 200)
    assert.equal(typeof response.body.token, 'string')
    assert.equal(response.body.user.email, 'test1234@wp.pl')
    assert.equal(response.body.user.is_admin, 0)
  })

  it('odrzuca złe hasło', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test1234@wp.pl', password: 'zlehaslo' })

    assert.equal(response.status, 401)
    assert.equal(response.body.error, 'unauthorized')
  })

  it('pokazuje bieżącego użytkownika tylko z tokenem', async () => {
    const anonymous = await request(app).get('/api/auth/me')
    assert.equal(anonymous.status, 401)

    const account = await registerAccount()
    const current = await request(app).get('/api/auth/me').set(bearer(account.token))

    assert.equal(current.status, 200)
    assert.equal(current.body.email, account.email)
    assert.equal(current.body.password_hash, undefined)

    const broken = await request(app).get('/api/auth/me').set(bearer('nie-token'))
    assert.equal(broken.status, 401)
  })
})

describe('katalog', () => {
  it('szuka po nazwie i sortuje po cenie', async () => {
    const response = await request(app)
      .get('/api/products')
      .query({ category: 'kuchnia', search: 'deska', sort: 'price_asc' })

    assert.equal(response.status, 200)
    assert.equal(response.body.items.length, 1)
    assert.equal(response.body.items[0].slug, 'deska-debowa')
    assert.equal(response.body.page, 1)
  })

  it('daje czajnikowi zdjęcie czajnika i dzieli katalog na strony', async () => {
    const kettle = await productBySlug('czajnik-emaliowany')
    const prompt = decodeURIComponent(kettle.image_url.split('?')[0])

    assert.match(kettle.image_url, /^https:\/\/placeholdr\.dev\/600x600\//)
    assert.match(kettle.image_url, /seed=1$/)
    assert.match(prompt, /enamel whistling kettle product photo/)

    const secondPage = await request(app).get('/api/products').query({ page: 2 })
    assert.equal(secondPage.status, 200)
    assert.equal(secondPage.body.page_size, 6)
    assert.equal(secondPage.body.total, 8)
    assert.equal(secondPage.body.page_count, 2)
    assert.equal(secondPage.body.items.length, 2)

    const missingPage = await request(app).get('/api/products').query({ page: 3 })
    assert.equal(missingPage.status, 400)
    assert.equal(missingPage.body.error, 'validation')
  })
})

describe('koszyk', () => {
  it('wymaga logowania', async () => {
    const response = await request(app).get('/api/cart')

    assert.equal(response.status, 401)
    assert.equal(response.body.error, 'unauthorized')
  })

  it('dodaje, zmienia ilość i usuwa pozycję', async () => {
    const account = await registerAccount()
    const product = await productBySlug('czajnik-emaliowany')
    const added = await request(app)
      .post('/api/cart/items')
      .set(bearer(account.token))
      .send({ product_id: product.id, quantity: 2 })

    assert.equal(added.status, 201)
    assert.equal(added.body.items.length, 1)
    assert.equal(added.body.items[0].quantity, 2)

    const changed = await request(app)
      .patch(`/api/cart/items/${added.body.items[0].id}`)
      .set(bearer(account.token))
      .send({ quantity: 1 })

    assert.equal(changed.status, 200)
    assert.equal(changed.body.items[0].quantity, 1)

    const removed = await request(app)
      .delete(`/api/cart/items/${added.body.items[0].id}`)
      .set(bearer(account.token))

    assert.equal(removed.status, 200)
    assert.deepEqual(removed.body.items, [])
  })

  it('nie pozwala wziąć więcej niż jest na stanie', async () => {
    const account = await registerAccount()
    const product = await productBySlug('wazon-ceramiczny')
    const response = await request(app)
      .post('/api/cart/items')
      .set(bearer(account.token))
      .send({ product_id: product.id, quantity: product.stock + 1 })

    assert.equal(response.status, 400)
    assert.equal(response.body.error, 'validation')
  })
})

describe('zamówienia', () => {
  it('wymaga logowania', async () => {
    const response = await request(app).get('/api/orders')

    assert.equal(response.status, 401)
    assert.equal(response.body.error, 'unauthorized')
  })

  it('składa zamówienie z koszyka i opróżnia go', async () => {
    const account = await registerAccount()
    const product = await productBySlug('skakanka-stalowa')
    const added = await request(app)
      .post('/api/cart/items')
      .set(bearer(account.token))
      .send({ product_id: product.id, quantity: 2 })

    assert.equal(added.status, 201)

    const placed = await request(app)
      .post('/api/orders')
      .set(bearer(account.token))
      .send(delivery)

    assert.equal(placed.status, 201)
    assert.equal(placed.body.status, 'zlozone')
    assert.equal(placed.body.total_cents, product.price_cents * 2)
    assert.equal(placed.body.items.length, 1)
    assert.equal(placed.body.items[0].product_name, product.name)

    const cart = await request(app).get('/api/cart').set(bearer(account.token))
    assert.deepEqual(cart.body.items, [])

    const history = await request(app).get('/api/orders').set(bearer(account.token))
    assert.equal(history.status, 200)
    assert.equal(history.body.length, 1)
    assert.equal(history.body[0].id, placed.body.id)
  })

  it('nie oddaje zamówienia innemu użytkownikowi', async () => {
    const buyer = await registerAccount()
    const product = await productBySlug('mata-treningowa')
    await request(app)
      .post('/api/cart/items')
      .set(bearer(buyer.token))
      .send({ product_id: product.id, quantity: 1 })

    const placed = await request(app)
      .post('/api/orders')
      .set(bearer(buyer.token))
      .send(delivery)

    assert.equal(placed.status, 201)

    const other = await registerAccount()
    const foreign = await request(app)
      .get(`/api/orders/${placed.body.id}`)
      .set(bearer(other.token))

    assert.equal(foreign.status, 404)
    assert.equal(foreign.body.error, 'not_found')
  })

  it('nie składa zamówienia z pustego koszyka', async () => {
    const account = await registerAccount()
    const response = await request(app)
      .post('/api/orders')
      .set(bearer(account.token))
      .send(delivery)

    assert.equal(response.status, 400)
    assert.equal(response.body.error, 'validation')
  })
})

describe('administrator', () => {
  async function login(email, password) {
    const response = await request(app).post('/api/auth/login').send({ email, password })
    assert.equal(response.status, 200)
    return response.body.token
  }

  it('broni tworzenia kategorii przed gościem i zwykłym kontem', async () => {
    const anonymous = await request(app).post('/api/categories').send({ name: 'Ogród' })
    assert.equal(anonymous.status, 401)

    const customer = await login('test1234@wp.pl', 'test1234')
    const forbidden = await request(app)
      .post('/api/categories')
      .set(bearer(customer))
      .send({ name: 'Ogród' })
    assert.equal(forbidden.status, 403)
    assert.equal(forbidden.body.error, 'forbidden')
  })

  it('dodaje kategorię i produkt ze zdjęciem przedmiotu, potem cenę, stan i plik', async () => {
    const token = await login('admin1234@wp.pl', 'admin1234')
    const category = await request(app)
      .post('/api/categories')
      .set(bearer(token))
      .send({ name: 'Naczynia' })

    assert.equal(category.status, 201)
    assert.equal(category.body.slug, 'naczynia')

    const again = await request(app)
      .post('/api/categories')
      .set(bearer(token))
      .send({ name: 'Naczynia' })
    assert.equal(again.status, 201)
    assert.equal(again.body.slug, 'naczynia-2')

    const kitchen = await request(app).get('/api/categories/kuchnia')
    const created = await request(app)
      .post('/api/products')
      .set(bearer(token))
      .send({
        name: 'Kubek',
        description: 'Kubek do kawy.',
        price_cents: 2500,
        stock: 5,
        category_id: kitchen.body.id,
        image_prompt: 'red ceramic mug',
      })

    assert.equal(created.status, 201)
    assert.equal(created.body.image_file, undefined)
    assert.match(decodeURIComponent(created.body.image_url.split('?')[0]), /red ceramic mug product photo/)
    assert.match(created.body.image_url, /seed=1$/)

    const updated = await request(app)
      .patch(`/api/products/${created.body.id}`)
      .set(bearer(token))
      .send({ price_cents: 1990, stock: 3 })

    assert.equal(updated.status, 200)
    assert.equal(updated.body.price_cents, 1990)
    assert.equal(updated.body.stock, 3)

    const customer = await login('test1234@wp.pl', 'test1234')
    const blocked = await request(app)
      .patch(`/api/products/${created.body.id}`)
      .set(bearer(customer))
      .send({ price_cents: 100, stock: 1 })
    assert.equal(blocked.status, 403)

    const wrongType = await request(app)
      .post(`/api/products/${created.body.id}/image`)
      .set(bearer(token))
      .attach('image', Buffer.from('nie-zdjecie'), { filename: 'not.gif', contentType: 'image/gif' })
    assert.equal(wrongType.status, 400)
    assert.equal(wrongType.body.error, 'validation')

    const uploaded = await request(app)
      .post(`/api/products/${created.body.id}/image`)
      .set(bearer(token))
      .attach('image', Buffer.from([0xff, 0xd8, 0xff, 0xd9]), { filename: 'mug.jpg', contentType: 'image/jpeg' })

    assert.equal(uploaded.status, 200)
    assert.match(uploaded.body.image_url, /^\/api\/media\/[a-f0-9]{32}\.jpg$/)

    const file = await request(app).get(uploaded.body.image_url)
    assert.equal(file.status, 200)

    const missing = await request(app).get('/api/media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg')
    assert.equal(missing.status, 404)
    assert.equal(missing.body.error, 'not_found')

    const invalidName = await request(app).get('/api/media/nie-plik')
    assert.equal(invalidName.status, 400)
    assert.equal(invalidName.body.error, 'validation')

    const removed = await request(app)
      .delete(`/api/products/${created.body.id}/image`)
      .set(bearer(token))

    assert.equal(removed.status, 200)
    assert.match(removed.body.image_url, /^https:\/\/placeholdr\.dev\//)
  })
})
