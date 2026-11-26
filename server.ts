import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_FLAVOURS = new Set(['rhubarb', 'passion', 'indigo', 'cucumber']);
const SINGLE_PACK_PRICE_CENTS = 2400;
const MIXED_PACK_PRICE_CENTS = 2600;
const DEPOSIT_PER_CAN_CENTS = 15;
const CANS_PER_PACK = 12;
const DELIVERY_CENTS = 0;

interface CheckoutItemInput {
  id: string;
  type: 'single' | 'mixed';
  flavours: string[];
  quantity: number;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'sprig-demo-storefront' });
  });

  app.post('/api/checkout', (req, res) => {
    const body = req.body as { items?: unknown };

    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      res.status(400).json({
        error: 'Cart is empty. Add at least one 12-pack before checking out.',
      });
      return;
    }

    if (body.items.length > 50) {
      res.status(400).json({
        error: 'Too many line items in demo cart.',
      });
      return;
    }

    let subtotalCents = 0;
    let totalPacks = 0;
    const validatedItems: Array<{
      id: string;
      type: 'single' | 'mixed';
      flavours: string[];
      quantity: number;
      unitPriceCents: number;
      lineTotalCents: number;
    }> = [];

    for (const rawItem of body.items) {
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({ error: 'Invalid cart item payload.' });
        return;
      }

      const item = rawItem as Partial<CheckoutItemInput>;
      if (typeof item.id !== 'string' || item.id.trim().length === 0) {
        res.status(400).json({ error: 'Each cart item requires a valid id.' });
        return;
      }

      if (item.type !== 'single' && item.type !== 'mixed') {
        res.status(400).json({ error: 'Invalid pack type. Must be "single" or "mixed".' });
        return;
      }

      if (
        typeof item.quantity !== 'number' ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 99
      ) {
        res.status(400).json({ error: 'Quantity must be an integer between 1 and 99.' });
        return;
      }

      if (!Array.isArray(item.flavours) || item.flavours.length !== CANS_PER_PACK) {
        res.status(400).json({
          error: `Every pack must contain exactly ${CANS_PER_PACK} cans.`,
        });
        return;
      }

      for (const f of item.flavours) {
        if (typeof f !== 'string' || !VALID_FLAVOURS.has(f)) {
          res.status(400).json({ error: `Unknown flavour identifier: ${String(f)}` });
          return;
        }
      }

      if (item.type === 'single') {
        const first = item.flavours[0];
        if (!item.flavours.every((f) => f === first)) {
          res.status(400).json({
            error: 'Single-flavour packs must contain 12 cans of the same flavour.',
          });
          return;
        }
      }

      const unitPriceCents =
        item.type === 'mixed' ? MIXED_PACK_PRICE_CENTS : SINGLE_PACK_PRICE_CENTS;
      const lineTotalCents = unitPriceCents * item.quantity;

      subtotalCents += lineTotalCents;
      totalPacks += item.quantity;

      validatedItems.push({
        id: item.id,
        type: item.type,
        flavours: item.flavours,
        quantity: item.quantity,
        unitPriceCents,
        lineTotalCents,
      });
    }

    const totalCans = totalPacks * CANS_PER_PACK;
    const depositCents = totalCans * DEPOSIT_PER_CAN_CENTS;
    const deliveryCents = DELIVERY_CENTS;
    const totalCents = subtotalCents + depositCents + deliveryCents;

    const now = new Date();
    const randomCode = Math.floor(1000 + Math.random() * 9000);
    const orderRef = `SPRIG-DEMO-${now.getFullYear()}-${randomCode}`;

    res.status(200).json({
      demo: true,
      orderRef,
      createdAt: now.toISOString(),
      currency: 'EUR',
      totalPacks,
      totalCans,
      subtotalCents,
      depositCents,
      deliveryCents,
      totalCents,
      items: validatedItems,
      notice:
        'Demo checkout completed. No real payment was collected and no physical order was dispatched.',
    });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`sprig. server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
