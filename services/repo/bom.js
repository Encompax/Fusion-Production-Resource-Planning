const { run, all, get } = require('../db');

function buildScopedProductId(productId, workspaceKey = null) {
  const scope = String(workspaceKey || 'legacy-default').trim();
  return `${scope}::${productId}`;
}

async function createBom(productId, components, scope = {}) {
  const workspaceKey = scope.workspaceKey || 'legacy-default';
  const scopedProductId = buildScopedProductId(productId, workspaceKey);
  await run(
    'INSERT OR REPLACE INTO bom (productId, externalProductId, workspaceKey, organizationName) VALUES (?,?,?,?)',
    [scopedProductId, productId, workspaceKey, scope.organizationName || null]
  );
  // remove existing components
  await run('DELETE FROM bom_components WHERE productId = ?', [scopedProductId]);
  for (const c of components) {
    await run(
      'INSERT INTO bom_components (productId, sku, quantity, workspaceKey, externalProductId) VALUES (?,?,?,?,?)',
      [scopedProductId, c.sku, c.quantity, workspaceKey, productId]
    );
  }
  return getBom(productId, workspaceKey);
}

async function getBom(productId, workspaceKey = null) {
  let product;
  if (workspaceKey) {
    product = await get(
      'SELECT * FROM bom WHERE externalProductId = ? AND workspaceKey = ?',
      [productId, workspaceKey]
    );
  } else {
    product = await get(
      'SELECT * FROM bom WHERE externalProductId = ? OR productId = ? ORDER BY workspaceKey DESC LIMIT 1',
      [productId, productId]
    );
  }
  if (!product) return null;
  const components = await all('SELECT sku, quantity FROM bom_components WHERE productId = ?', [product.productId]);
  return {
    productId: product.externalProductId || productId,
    workspaceKey: product.workspaceKey || null,
    organizationName: product.organizationName || null,
    components
  };
}

async function listBoms(workspaceKey = null) {
  const products = workspaceKey
    ? await all('SELECT externalProductId, workspaceKey FROM bom WHERE workspaceKey = ? ORDER BY externalProductId ASC', [workspaceKey])
    : await all('SELECT externalProductId, workspaceKey FROM bom ORDER BY externalProductId ASC');
  const entries = [];
  for (const product of products) {
    entries.push(await getBom(product.externalProductId, product.workspaceKey));
  }
  return entries;
}

module.exports = { createBom, getBom, listBoms };
