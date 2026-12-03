process.env.extensions_mongodbStore_uri = 'mongodb://127.0.0.1:27017/sales-test'
process.env['db:salesDatabaseName'] = 'sales-test'

require('should')
const mongo = require('../lib/mongo')
const verify = require('../lib/verify')
const usageCheck = require('../lib/usageCheck')
const gumroad = require('../lib/gumroad')

describe('sales', () => {
  let client

  before(async () => {
    client = await mongo()
  })

  after(() => client.close())

  beforeEach(async () => {
    await mongo.db().collection('sales').deleteMany({})
    await mongo.db().collection('products').deleteMany({})
    await mongo.db().collection('versions').deleteMany({})
    await mongo.db().collection('instances').deleteMany({})
    await mongo.db().collection('usages').deleteMany({})
  })

  it('should store gumroad purchases', async () => {
    await gumroad({ license_key: 'foo', product_id: 1 })

    const sale = await mongo.db().collection('sales').findOne({ license_key: 'foo' })
    sale.product_id.should.be.eql(1)
    sale.purchaseDate.should.be.instanceOf(Date)
  })

  it('should return license key is not valid if not found in sales', async () => {
    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(1)
    res.message.should.be.eql('License key is not valid')
  })

  it('should verify existing subscription', async () => {
    const lastMonth = new Date()
    lastMonth.setMonth(lastMonth.getMonth() - 1)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: lastMonth,
      license_key: 'foo',
      product_id: 1,
      paymentType: 'manual'
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.paymentType.should.be.eql('manual')
    res.message.should.be.eql('License key verified as yearly subscription')
  })

  it('should reject expired subscription', async () => {
    const lastYear = new Date()
    lastYear.setMonth(lastYear.getMonth() - 15)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: lastYear,
      license_key: 'foo',
      product_id: 1
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(1)
    res.message.should.be.containEql('The subscription associated to this license key has expired')
  })

  it('should warn about expiring subscription', async () => {
    const expiringMonthDate = new Date()
    expiringMonthDate.setMonth(expiringMonthDate.getMonth() - 11)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: expiringMonthDate,
      license_key: 'foo',
      product_id: 1
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.containEql('The subscription verified, but is about to expire')
  })

  it('should warn about subscription expired for one month', async () => {
    const expiringMonthDate = new Date()
    expiringMonthDate.setMonth(expiringMonthDate.getMonth() - 13)
    expiringMonthDate.setDate(expiringMonthDate.getDate() + 1)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: expiringMonthDate,
      license_key: 'foo',
      product_id: 1
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.containEql('The subscription is no longer active probably due to failed payment or deactivation. The subscription can be used maximum one month in inactive state.')
  })

  it('should verify existing subscription with existing reoccuring payment', async () => {
    const originalPurchase = new Date()
    originalPurchase.setFullYear(originalPurchase.getFullYear() - 1)

    const reoccuringPurchase = new Date()
    reoccuringPurchase.setDate(reoccuringPurchase.getDate() - 2)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: originalPurchase,
      email: 'a@a.com',
      license_key: 'foo',
      permalink: '1'
    })

    await mongo.db().collection('sales').insertOne({
      purchaseDate: reoccuringPurchase,
      license_key: 'different',
      email: 'a@a.com',
      permalink: '1'
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1,
      permalink: '1'
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('License key verified as yearly subscription')
  })

  it('should verify existing subscription with existing reoccuring payment and use case insensitive pairing by email', async () => {
    const originalPurchase = new Date()
    originalPurchase.setFullYear(originalPurchase.getFullYear() - 1)

    const reoccuringPurchase = new Date()
    reoccuringPurchase.setDate(reoccuringPurchase.getDate() - 2)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: originalPurchase,
      email: 'a@a.com',
      license_key: 'foo',
      permalink: '1'
    })

    await mongo.db().collection('sales').insertOne({
      purchaseDate: reoccuringPurchase,
      license_key: 'different',
      email: 'A@a.com',
      permalink: '1'
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1,
      permalink: '1'
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('License key verified as yearly subscription')
  })

  it('should verify existing subscription with existing reoccuring payment and pair by email with regexp special characters', async () => {
    const originalPurchase = new Date()
    originalPurchase.setFullYear(originalPurchase.getFullYear() - 1)

    const reoccuringPurchase = new Date()
    reoccuringPurchase.setDate(reoccuringPurchase.getDate() - 2)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: originalPurchase,
      email: 'john+shop@a.com',
      license_key: 'foo',
      permalink: '1'
    })

    await mongo.db().collection('sales').insertOne({
      purchaseDate: reoccuringPurchase,
      license_key: 'different',
      email: 'john+shop@a.com',
      permalink: '1'
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1,
      permalink: '1'
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('License key verified as yearly subscription')
  })

  it('should not pair reoccuring payment by email matching only as regexp', async () => {
    const originalPurchase = new Date()
    originalPurchase.setMonth(originalPurchase.getMonth() - 15)

    const reoccuringPurchase = new Date()
    reoccuringPurchase.setDate(reoccuringPurchase.getDate() - 2)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: originalPurchase,
      email: 'john.shop@a.com',
      license_key: 'foo',
      permalink: '1'
    })

    await mongo.db().collection('sales').insertOne({
      purchaseDate: reoccuringPurchase,
      license_key: 'different',
      email: 'johnxshop@a.com',
      permalink: '1'
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1,
      permalink: '1'
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(1)
    res.message.should.containEql('The subscription associated to this license key has expired')
  })

  it('should verify existing subscription using purchaser_id is exists in the original sale', async () => {
    const originalPurchase = new Date()
    originalPurchase.setFullYear(originalPurchase.getFullYear() - 1)

    const reoccuringPurchase = new Date()
    reoccuringPurchase.setDate(reoccuringPurchase.getDate() - 2)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: originalPurchase,
      email: 'a@a.com',
      purchaser_id: 1,
      license_key: 'foo',
      permalink: '1'
    })

    await mongo.db().collection('sales').insertOne({
      purchaseDate: reoccuringPurchase,
      license_key: 'different',
      purchaser_id: 1,
      email: 'different@emai;.com',
      permalink: '1'
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1,
      permalink: '1'
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('License key verified as yearly subscription')
  })

  it('should verify existing subscription matching license_key if the email is changed', async () => {
    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1,
      permalink: '1'
    })

    const originalPurchase = new Date()
    originalPurchase.setFullYear(originalPurchase.getFullYear() - 2)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: originalPurchase,
      email: 'a@a.com',
      license_key: 'foo',
      permalink: '1'
    })

    await mongo.db().collection('sales').insertOne({
      purchaseDate: new Date(),
      email: 'b@b.com',
      license_key: 'foo',
      permalink: '1'
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('License key verified as yearly subscription')
  })

  it('should verify valid perpetual license', async () => {
    const lastMonth = new Date()
    lastMonth.setMonth(lastMonth.getMonth() - 1)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: lastMonth,
      license_key: 'foo',
      product_id: 1
    })

    await mongo.db().collection('products').insertOne({
      validFor: 6,
      product_id: 1
    })

    await mongo.db().collection('versions').insertOne({
      version: '1.1.1',
      releaseDate: new Date()
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('License key verified')
  })

  it('should reject expired perpetual license', async () => {
    const lastYear = new Date()
    lastYear.setMonth(lastYear.getMonth() - 12)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: lastYear,
      license_key: 'foo',
      product_id: 1
    })

    await mongo.db().collection('products').insertOne({
      validFor: 6,
      product_id: 1
    })

    await mongo.db().collection('versions').insertOne({
      version: '1.1.1',
      releaseDate: new Date()
    })

    await mongo.db().collection('versions').insertOne({
      version: '0.0.0',
      releaseDate: new Date(1990, 0, 1)
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.1'
    })

    res.status.should.be.eql(1)
    res.message.should.containEql('The latest eligible version for this license key is 0.0.0')
  })

  it('should reject perpetual license with missing version based on the last existing', async () => {
    const lastYear = new Date()
    lastYear.setMonth(lastYear.getMonth() - 12)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: lastYear,
      license_key: 'foo',
      product_id: 1
    })

    await mongo.db().collection('products').insertOne({
      validFor: 6,
      product_id: 1
    })

    await mongo.db().collection('versions').insertOne({
      version: '1.1.1',
      releaseDate: new Date()
    })

    await mongo.db().collection('versions').insertOne({
      version: '0.0.0',
      releaseDate: new Date(1990, 0, 1)
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.2'
    })

    res.status.should.be.eql(1)
    res.message.should.containEql('The license key is not valid for version 1.1.2 because the 6 months')
  })

  it('should verify perpetual license with missing version based on the last existing', async () => {
    const lastYear = new Date()
    lastYear.setMonth(lastYear.getMonth() - 12)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: lastYear,
      license_key: 'foo',
      product_id: 1
    })

    await mongo.db().collection('products').insertOne({
      validFor: 6,
      product_id: 1
    })

    await mongo.db().collection('versions').insertOne({
      version: '1.1.1',
      releaseDate: lastYear
    })

    const res = await verify({
      licenseKey: 'foo',
      version: '1.1.2'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('License key verified')
  })

  it('should update instances', async () => {
    const lastMonth = new Date()
    lastMonth.setMonth(lastMonth.getMonth() - 1)

    await mongo.db().collection('sales').insertOne({
      purchaseDate: lastMonth,
      license_key: 'foo',
      product_id: 1
    })

    await mongo.db().collection('products').insertOne({
      isYearly: true,
      product_id: 1
    })

    await verify({
      licenseKey: 'foo',
      ip: '192.168.0.1',
      hostId: 'x',
      version: '1.1.1'
    })

    const res = await mongo.db().collection('instances').find({}).toArray()
    res.should.have.length(1)
    res[0].status.should.be.eql(0)
    res[0].ip.should.be.eql('192.168.0.1')
    res[0].hostId.should.be.eql('x')
    res[0].licenseKey.should.be.eql('foo')
    res[0].lastVerification.should.be.ok()
  })

  it('should verify free license if numberOfTemplates less or eql 5', async () => {
    const res = await verify({
      licenseKey: 'free',
      numberOfTemplates: 1,
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('Using free license')
  })

  it('should start enterprise trial if free license and number of templates is higher then 5', async () => {
    const res = await verify({
      licenseKey: 'free',
      numberOfTemplates: 6,
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('Starting one month enterprise trial')
  })

  it('should reject trial after one month if number of templates higher', async () => {
    const lastYear = new Date()
    lastYear.setFullYear(lastYear.getFullYear() - 1)

    await mongo.db().collection('instances').insertOne({
      trialStart: lastYear,
      license_key: 'foo',
      ip: '192.168.0.1',
      hostId: 'a'
    })

    const res = await verify({
      licenseKey: 'free',
      ip: '192.168.0.1',
      hostId: 'a',
      numberOfTemplates: 6,
      version: '1.1.1'
    })

    res.status.should.be.eql(1)
    res.message.should.be.eql('Enterprise trial expired')
  })

  it('should start enterprise trial if free license, number of templates is higher then 5 and free instance already registered', async () => {
    await mongo.db().collection('instances').insertOne({
      ip: '192.168.0.1',
      license: 'free',
      hostId: 'a'
    })

    const res = await verify({
      licenseKey: 'free',
      ip: '192.168.0.1',
      hostId: 'a',
      numberOfTemplates: 6,
      version: '1.1.1'
    })

    res.status.should.be.eql(0)
    res.message.should.be.eql('Starting one month enterprise trial')
  })

  it('usageCheck should insert new doc to the usages and return ok when db empty', async () => {
    const res = await usageCheck({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'a',
      checkInterval: 60000
    })

    res.status.should.be.eql(0)

    const usages = await mongo.db().collection('usages').find({}).toArray()
    usages.should.have.length(1)
    usages[0].licenseKey.should.be.eql('foo')
    usages[0].ip.should.be.eql('1.2.3.4')
    usages[0].hostId.should.be.eql('a')
  })

  it('usageCheck should return status 1 when parallel usage detected', async () => {
    await mongo.db().collection('usages').insertOne({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'a',
      createdAt: new Date(new Date().getTime() - 5005)
    })

    await mongo.db().collection('usages').insertOne({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'b',
      createdAt: new Date(new Date().getTime() - 3000)
    })

    const res = await usageCheck({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'a',
      checkInterval: 5000
    })

    res.status.should.be.eql(1)
  })

  it('usageCheck should return status 1 and hostname when parallel usage detected', async () => {
    await mongo.db().collection('usages').insertOne({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: `${Buffer.from('ahost').toString('base64')}:'aaa'}`,
      createdAt: new Date(new Date().getTime() - 5005)
    })

    await mongo.db().collection('usages').insertOne({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: `${Buffer.from('bhost').toString('base64')}:'aaa'}`,
      createdAt: new Date(new Date().getTime() - 3000)
    })

    const res = await usageCheck({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: `${Buffer.from('ahost').toString('base64')}:'aaa'}`,
      checkInterval: 5000
    })

    res.status.should.be.eql(1)
    res.message.should.containEql('bhost')
  })

  it('usageCheck should return status 1 and ip when parallel usage detected', async () => {
    await mongo.db().collection('usages').insertOne({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'a',
      createdAt: new Date(new Date().getTime() - 5005)
    })

    await mongo.db().collection('usages').insertOne({
      licenseKey: 'foo',
      ip: '1.2.3.5',
      hostId: 'b',
      createdAt: new Date(new Date().getTime() - 3000)
    })

    const res = await usageCheck({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'a',
      checkInterval: 5000
    })

    res.status.should.be.eql(1)
    res.message.should.containEql('1.2.3.5')
  })

  it('usageCheck should return status 0 when parallel usage is older', async () => {
    await mongo.db().collection('usages').insertOne({
      licenseKey: 'foo',
      ip: 'x.x.x.x',
      hostId: 'b',
      createdAt: new Date((new Date().getTime() - 10000))
    })

    const res = await usageCheck({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'a',
      checkInterval: 1000
    })

    res.status.should.be.eql(0)
  })

  it('usageCheck should return status 0 for same instance or different keys', async () => {
    await mongo.db().collection('usages').insertOne({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'a',
      createdAt: new Date((new Date().getTime() - 1000))
    })

    await mongo.db().collection('usages').insertOne({
      licenseKey: 'different',
      ip: '1.2.3.4',
      hostId: 'a',
      createdAt: new Date((new Date().getTime() - 1000))
    })

    const res = await usageCheck({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'a',
      checkInterval: 10000
    })

    res.status.should.be.eql(0)
  })

  it('usageCheck should return status 0 when one instance shuts down and second starts immediately', async () => {
    await mongo.db().collection('usages').insertOne({
      licenseKey: 'foo',
      ip: 'x.x.x.x',
      hostId: 'b',
      createdAt: new Date(new Date().getTime() - 1000)
    })

    const res = await usageCheck({
      licenseKey: 'foo',
      ip: '1.2.3.4',
      hostId: 'a',
      checkInterval: 60000
    })

    res.status.should.be.eql(0)
  })
})
