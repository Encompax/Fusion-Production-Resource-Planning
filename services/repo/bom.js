const { run, all, get } = require('../db');
const { v4: uuidv4 } = require('uuid');

async function createBom(productId, components) {
  await run('INSERT OR REPLACE INTO bom (productId) VALUES (?)', [productId]);
  // remove existing components
  await run('DELETE FROM bom_components WHERE productId = ?', [productId]);
  for (const c of components) {
    await run('INSERT INTO bom_components (productId, sku, quantity) VALUES (?,?,?)', [productId, c.sku, c.quantity]);
  }
  return getBom(productId);
}

async function getBom(productId) {
  const product = await get('SELECT * FROM bom WHERE productId = ?', [productId]);
  if (!product) return null;
  const components = await all('SELECT sku, quantity FROM bom_components WHERE productId = ?', [productId]);
  return { productId, components };
}

module.exports = { createBom, getBom };
