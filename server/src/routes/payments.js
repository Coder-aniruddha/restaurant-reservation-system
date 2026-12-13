import { Router } from 'express';
import Stripe from 'stripe';
import Order from '../models/Order.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

export async function handleStripeWebhook(req, res) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).json({ message: 'Stripe webhook is not configured.' });
  }
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    return res.status(400).json({ message: `Webhook signature failed: ${error.message}` });
  }
  if (event.type === 'checkout.session.completed') {
    const orderId = event.data.object.metadata?.orderId;
    if (orderId) await Order.findByIdAndUpdate(orderId, { paymentStatus: 'paid' });
  }
  if (event.type === 'checkout.session.expired') {
    const orderId = event.data.object.metadata?.orderId;
    if (orderId) await Order.findByIdAndUpdate(orderId, { paymentStatus: 'failed' });
  }
  return res.json({ received: true });
}

router.post('/orders/:id/checkout', requireAuth, async (req, res, next) => {
  try {
    if (!process.env.STRIPE_SECRET_KEY) {
      return res.status(503).json({ message: 'Stripe is not configured. Set STRIPE_SECRET_KEY in the server environment.' });
    }
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (req.user.role !== 'admin' && order.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'You can only pay for your own orders.' });
    }
    if (order.status === 'cancelled') return res.status(409).json({ message: 'Cancelled orders cannot be paid.' });

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const appUrl = (process.env.PUBLIC_APP_URL || 'http://localhost:4200').replace(/\/$/, '');
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      success_url: `${appUrl}/orders?payment=success&order=${order.id}`,
      cancel_url: `${appUrl}/orders?payment=cancelled&order=${order.id}`,
      line_items: order.items.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency: process.env.STRIPE_CURRENCY || 'usd',
          unit_amount: item.priceCents,
          product_data: { name: item.name },
        },
      })),
      metadata: { orderId: order.id, userId: req.user.id },
    });
    order.stripeSessionId = session.id;
    await order.save();
    return res.json({ url: session.url });
  } catch (error) {
    return next(error);
  }
});

export default router;
