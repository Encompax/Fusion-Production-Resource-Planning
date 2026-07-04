const { v4: uuidv4 } = require('uuid');

const store = [];

function list() {
  return store.slice();
}

function receive(item) {
  const record = Object.assign({
    id: uuidv4(),
    receivedAt: new Date().toISOString()
  }, item || {});
  store.push(record);
  return record;
}

module.exports = {
  list,
  receive
};
