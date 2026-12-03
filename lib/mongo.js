const MongoDB = require('mongodb')
const dbName = process.env['db:salesDatabaseName'] || 'sales'
const usagesTtlSeconds = 60 * 60
let db

async function ensureUsagesTtlIndex () {
  const index = { name: 'createdAtTtl', expireAfterSeconds: usagesTtlSeconds }

  try {
    await db.db(dbName).collection('usages').createIndex({ createdAt: 1 }, index)
  } catch (e) {
    if (e.code !== 85) {
      throw e
    }

    // the index already exists with a different expireAfterSeconds, update it in place
    await db.db(dbName).command({ collMod: 'usages', index })
  }
}

async function ensureIndex (collection, keys, name) {
  try {
    await db.db(dbName).collection(collection).createIndex(keys, { name })
  } catch (e) {
    if (e.code === 68 || (e.code === 85 && e.message.startsWith('Index already exists with a different name:'))) {
      console.log(`${collection} index ${name} already exists`)
      return
    }

    console.warn(`Unable to create ${collection} index ${name}; continuing startup`, e)
  }
}

module.exports = async () => {
  const connectionString = process.env.extensions_mongodbStore_uri || 'mongodb://localhost:27017/sales-tes'

  const options = {
    connectTimeoutMS: 10000,
    socketTimeoutMS: 60000
  }

  db = await MongoDB.MongoClient.connect(connectionString, options)

  console.log('ensuring indexes')
  await ensureUsagesTtlIndex().catch((e) => console.warn('Unable to create usages ttl index; continuing startup', e))
  await ensureIndex('instances', { hostId: 1, ip: 1 }, 'hotIdIp')
  await ensureIndex('sales', { license_key: 1 }, 'licenseKey')
  await ensureIndex('sales', { purchaser_id: 1 }, 'purchaserId')
  await ensureIndex('usages', { licenseKey: 1, createdAt: 1 }, 'licenseKeyCreatedAt')

  return db
}

module.exports.db = () => db.db(dbName)
