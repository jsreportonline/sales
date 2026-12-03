const http = require('http')
const mongo = require('./lib/mongo')
const verify = require('./lib/verify')
const usageCheck = require('./lib/usageCheck')
const gumroad = require('./lib/gumroad')

async function processRequest (req, res, data) {
  const m = JSON.parse(data)

  if (req.url === '/verification') {
    m.ip = (req.headers['x-forwarded-for'] || req.connection.remoteAddress).split(',')[0]
    console.log('verifying ' + JSON.stringify(m))
    const out = JSON.stringify(await verify(m))
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json')
    console.log(out)
    return res.end(out)
  }

  if (req.url === '/usage-check') {
    m.ip = (req.headers['x-forwarded-for'] || req.connection.remoteAddress).split(',')[0]
    console.log('usage check ' + JSON.stringify(m))
    const out = JSON.stringify(await usageCheck(m))
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json')
    console.log(out)
    return res.end(out)
  }

  if (req.url === '/gumroad-hook') {
    console.log('gumroad ' + data)
    await gumroad(m)
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json')
    return res.end('ok')
  }

  res.statusCode = 400
  res.setHeader('Content-Type', 'text/plain')
  res.end('not found')
}

async function start () {
  console.log('starting')
  await mongo()

  const server = http.createServer((req, res) => {
    if (req.method === 'GET') {
      res.statusCode = 200
      res.setHeader('Content-Type', 'text/plain')
      return res.end('ok')
    }

    const data = []
    req.on('data', function (chunk) {
      data.push(chunk)
    })

    req.on('end', async function () {
      try {
        await processRequest(req, res, Buffer.concat(data).toString())
      } catch (e) {
        console.error(e)
        res.statusCode = 500
        res.setHeader('Content-Type', 'text/plain')
        res.end(e.stack)
      }
    })
  })

  server.listen(1500)
  console.log('running')
}

start()
