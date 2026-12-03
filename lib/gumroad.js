const db = require('./mongo').db

module.exports = (m) => {
  return db().collection('sales').insertOne(Object.assign({}, m, { purchaseDate: new Date() }))
}
