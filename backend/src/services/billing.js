/**
 * UniVex — Stripe Billing Service
 * Handles subscriptions, webhooks, customer portal
 */
const logger = require('../utils/logger');
const { db }  = require('../config/database');

let stripe;
function getStripe() {
  if (!stripe) {
    if (!process.env.STRIPE_SECRET_KEY) {
      logger.warn('STRIPE_SECRET_KEY not set — billing disabled');
      return null;
    }
    stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  }
  return stripe;
}

const PLANS = {
  starter:      { monthly: process.env.STRIPE_PRICE_STARTER      || 'price_starter_monthly',      name: 'Starter' },
  professional: { monthly: process.env.STRIPE_PRICE_PROFESSIONAL || 'price_professional_monthly', name: 'Professional' },
  enterprise:   { monthly: process.env.STRIPE_PRICE_ENTERPRISE   || 'price_enterprise_monthly',   name: 'Enterprise' },
};

module.exports = {
  PLANS,

  async getOrCreateCustomer(tenant, adminEmail, adminName) {
    const s = getStripe();
    if (!s) return null;
    if (tenant.stripe_customer_id) return tenant.stripe_customer_id;

    const customer = await s.customers.create({
      email: adminEmail,
      name:  tenant.name,
      metadata: { tenant_id: tenant.id, tenant_slug: tenant.slug },
    });
    await db.query('UPDATE tenants SET stripe_customer_id=$1 WHERE id=$2', [customer.id, tenant.id]);
    return customer.id;
  },

  async createCheckoutSession(tenantId, plan, successUrl, cancelUrl) {
    const s = getStripe();
    if (!s) throw new Error('Stripe not configured');

    const tenant = await db.one('SELECT id,name,slug,owner_email,stripe_customer_id,stripe_subscription_id,status FROM tenants WHERE id=$1', [tenantId]);
    const priceId = PLANS[plan]?.monthly;
    if (!priceId) throw new Error(`Unknown plan: ${plan}`);

    const session = await s.checkout.sessions.create({
      mode: 'subscription',
      customer: tenant.stripe_customer_id,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${successUrl}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  cancelUrl,
      metadata: { tenant_id: tenantId, plan },
      subscription_data: { metadata: { tenant_id: tenantId, plan } },
    });
    return session;
  },

  async createPortalSession(tenantId, returnUrl) {
    const s = getStripe();
    if (!s) throw new Error('Stripe not configured');
    const tenant = await db.one('SELECT stripe_customer_id FROM tenants WHERE id=$1', [tenantId]);
    if (!tenant?.stripe_customer_id) throw new Error('No Stripe customer found');
    const session = await s.billingPortal.sessions.create({
      customer:   tenant.stripe_customer_id,
      return_url: returnUrl,
    });
    return session.url;
  },

  async handleWebhook(payload, signature) {
    const s = getStripe();
    if (!s) return;
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) { logger.warn('STRIPE_WEBHOOK_SECRET not set'); return; }

    let event;
    try {
      event = s.webhooks.constructEvent(payload, signature, secret);
    } catch(e) {
      logger.error('Stripe webhook signature error:', e.message);
      throw e;
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const tenantId = session.metadata?.tenant_id;
        const plan     = session.metadata?.plan;
        if (tenantId && plan) {
          const planLimits = { starter:{students:100,teachers:10}, professional:{students:500,teachers:50}, enterprise:{students:5000,teachers:500} };
          const limits = planLimits[plan] || planLimits.professional;
          await db.query(
            `UPDATE tenants SET plan=$1,status='active',
              stripe_subscription_id=$2,
              subscription_ends_at=NOW()+INTERVAL '1 year',
              max_students=$3,max_teachers=$4,updated_at=NOW()
             WHERE id=$5`,
            [plan, session.subscription, limits.students, limits.teachers, tenantId]
          );
          logger.info(`Subscription activated: tenant=${tenantId} plan=${plan}`);
        }
        break;
      }
      case 'customer.subscription.deleted': {
        const sub   = event.data.object;
        const tenant = await db.one('SELECT id FROM tenants WHERE stripe_subscription_id=$1', [sub.id]);
        if (tenant) {
          await db.query("UPDATE tenants SET status='suspended',updated_at=NOW() WHERE id=$1", [tenant.id]);
          logger.warn(`Subscription cancelled: tenant=${tenant.id}`);
        }
        break;
      }
      case 'invoice.payment_failed': {
        const inv   = event.data.object;
        const tenant = await db.one('SELECT id,owner_email,name FROM tenants WHERE stripe_customer_id=$1', [inv.customer]);
        if (tenant) logger.warn(`Payment failed: tenant=${tenant.id} email=${tenant.owner_email}`);
        break;
      }
      case 'customer.subscription.updated': {
        const sub   = event.data.object;
        const tenant = await db.one('SELECT id FROM tenants WHERE stripe_subscription_id=$1', [sub.id]);
        if (tenant) {
          const newStatus = sub.status === 'active' ? 'active' : 'suspended';
          await db.query('UPDATE tenants SET status=$1,updated_at=NOW() WHERE id=$2', [newStatus, tenant.id]);
        }
        break;
      }
    }
  },
};
