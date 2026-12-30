const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
process.env.CLOUDINARY_CLOUD_NAME = 'portfolio'
process.env.CLOUDINARY_FOLDER = 'demo'
const db = {}
const uploader = {}
for (const [name, value] of Object.entries({ prisma: db, 'config/cloudinary': { uploader } })) {
  const id = require.resolve('../dist/' + name)
  require.cache[id] = { id, loaded: true, exports: { default: value, __esModule: true } }
}
const { bindPhotos, InvalidUpload, cleanupMedia, uploadMedia } = require('../dist/services/media')
let rows, destroyed

function matches(row, where) {
  return Object.entries(where).every(([key, v]) => {
    if (v instanceof Date) return +row[key] === +v
    if (v?.lte) return row[key] <= v.lte
    if (v?.gt) return row[key] > v.gt
    if (v?.in) return v.in.includes(row[key])
    if (v?.notIn) return !v.notIn.includes(row[key])
    return row[key] === v
  })
}
beforeEach(() => {
  rows = []
  destroyed = []
  db.mediaAsset = {
    create({ data }) { rows.push({ productId: null, avatarOfId: null, consumed: false, ...data }) },
    update({ where, data }) { Object.assign(rows.find(r => matches(r, where)), data) },
    findMany({ where }) { return rows.filter(r => matches(r, where)).map(r => ({ ...r })) },
    updateMany({ where, data }) {
      const selected = rows.filter(r => matches(r, where))
      selected.forEach(r => Object.assign(r, data))
      return { count: selected.length }
    },
    deleteMany({ where }) { rows = rows.filter(r => !matches(r, where)) },
  }
  uploader.upload_stream = (options, cb) => ({
    on() {},
    end() {
      assert.equal(rows.at(-1).publicId, options.public_id)
      assert.equal(options.overwrite, false)
      cb(null, { public_id: options.public_id, secure_url: 'https://example.org/' + options.public_id })
    },
  })
  uploader.destroy = async id => { destroyed.push(id); return { result: 'ok' } }
})

const upload = (avatar = false) => uploadMedia('alice', Buffer.from('photo'), avatar)

test('only fresh uploads owned by the seller can be attached once', async () => {
  const { url } = await upload()
  const avatar = await upload(true)
  for (const [user, photo] of [['bob', url], ['alice', avatar.url], ['alice', 'unknown']]) {
    await assert.rejects(bindPhotos(db, user, 'p', [], [photo]), InvalidUpload)
  }
  await bindPhotos(db, 'alice', 'p', [], [url])
  await assert.rejects(bindPhotos(db, 'alice', 'other', [], [url]), InvalidUpload)
  await cleanupMedia()
  assert.deepEqual(destroyed, [])
})

test('reordering retains photos, removal deletes only the detached managed asset', async () => {
  const a = await upload()
  const b = await upload()
  const photos = [a.url, b.url]
  await bindPhotos(db, 'alice', 'p', [], photos)
  await bindPhotos(db, 'alice', 'p', photos, [b.url, a.url])
  await cleanupMedia()
  assert.deepEqual(destroyed, [])
  await bindPhotos(db, 'alice', 'p', [...photos, 'legacy'], [b.url])
  await Promise.all([cleanupMedia(), cleanupMedia()])
  assert.deepEqual(destroyed, [a.publicId])
  assert.equal(rows[0].productId, 'p')
})

test('expired uploads cannot be attached and cleanup respects scope and avatar references', async () => {
  const a = await upload()
  await upload(true)
  await upload()
  await upload()
  rows.forEach(r => { r.dueAt = new Date(0) })
  rows[1].avatarOfId = 'alice'
  rows[2].cloud = 'university'
  rows[3].folder = 'other'
  await assert.rejects(bindPhotos(db, 'alice', 'p', [], [a.url]), InvalidUpload)
  await cleanupMedia()
  assert.deepEqual(destroyed, [a.publicId])
})

test('an interrupted upload stays reserved and failed cleanup retries after the lease', async () => {
  uploader.upload_stream = (_, cb) => ({ on() {}, end() { cb(new Error('timeout')) } })
  await assert.rejects(upload(), /timeout/)
  assert.equal(rows.length, 1)
  rows[0].dueAt = new Date(0)
  uploader.destroy = async () => { throw new Error('offline') }
  await cleanupMedia()
  assert.ok(rows[0].dueAt > new Date())
  assert.equal(rows[0].consumed, true)
  rows[0].dueAt = new Date(0)
  uploader.destroy = async () => ({ result: 'not found' })
  await cleanupMedia()
  assert.equal(rows.length, 0)
})
